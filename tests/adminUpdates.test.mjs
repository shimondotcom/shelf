// Admins hear on WhatsApp what's new on Shelf: at once on quiet days, in one summary on busy ones.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 't';

// The clock is set by hand.
const Real = Date;
let clock = Real.parse('2026-12-23T10:00:00Z');
globalThis.Date = class extends Real {
  constructor(...args) { super(...(args.length ? args : [clock])); }
  static now() { return clock; }
};
const at = (iso) => { clock = Real.parse(iso); };

const tables = {};
const sent = [];
let failing = false;
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String(row[k] ?? row.extra?.[k.replace('extra->>', '')] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('gte.')) return have >= v.slice(4);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host.endsWith('twilio.com')) {
    if (!url.pathname.includes('Messages')) return json({ contents: [] });
    if (failing) return json({ message: 'nope' }, 400);
    sent.push(Object.fromEntries(new URLSearchParams(String(init.body))));
    return json({ sid: 'SM1', status: 'queued' }, 201);
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') {
    const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r }));
    if (made.some((m) => rows.some((r) => r.id === m.id))) return json({ code: '23505', message: 'duplicate key value' }, 409);
    rows.push(...made);
    return reply(made);
  }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { hits.forEach((r) => rows.splice(rows.indexOf(r), 1)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
setRegistry((await import('../server/registry.js')).handlers);
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { createEntities } = await import('../lib/entities.js');
const { admin } = await import('../server/client.js');
const { updateLine, updateText } = await import('../server/agent/adminUpdates.js');

const ADMIN = 'noa@example.com';
const run = async (iso) => {
  at(iso);
  const before = sent.length;
  await invokeFunction('sendAdminUpdates', {});
  return sent.slice(before).map((m) => m.Body);
};
const add = (table, iso, row) => (tables[table] ||= []).push({ id: `x${ids++}`, created_date: iso, ...row });
const book = (iso, who, row = {}) => add('books', iso, { title: 'Secret Title', owner_email: `${who}@example.com`, status: 'available', ...row });
const person = (iso, who, row = {}) => add('users', iso, { email: `${who}@example.com`, full_name: who, ...row });
const state = () => tables.notification_queue.find((r) => r.category === 'admin_updates').payload;

// 10:00 UTC is noon in Israel, on a Wednesday.
beforeEach(async () => {
  failing = false;
  sent.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, {
    users: [
      { id: 'u1', email: ADMIN, full_name: 'Noa', role: 'admin', created_date: '2026-01-01T00:00:00Z' },
      { id: 'u2', email: 'dana@example.com', full_name: 'Dana', created_date: '2026-01-01T00:00:00Z' },
    ],
    whatsapp_links: [{ id: 'l1', user_id: 'u1', phone: '+972540000001' }],
    whatsapp_contacts: [{ id: 'c1', address: 'whatsapp:+972540000001', sender: 'whatsapp:+12165009420', user_email: ADMIN, lang: 'en', last_inbound_at: '2027-01-01T00:00:00Z' }],
  });
  book('2026-12-23T09:00:00Z', 'dana'); // before it was turned on
  assert.deepEqual(await run('2026-12-23T10:00:00Z'), []);
  assert.deepEqual(await run('2026-12-23T10:05:00Z'), []);
});

test('books added in a row make one message, without their titles, a few minutes later', async () => {
  book('2026-12-23T10:06:00Z', 'dana');
  book('2026-12-23T10:09:00.123456+00:00', 'dana');
  assert.deepEqual(await run('2026-12-23T10:10:00Z'), []);
  const [message] = await run('2026-12-23T10:15:00Z');
  assert.match(message, /^📚 Dana added 2 books\n\nI'll tell you when .*"stop updates"\.$/);
  assert.deepEqual(await run('2026-12-23T10:20:00Z'), []);
  book('2026-12-23T10:21:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T10:25:00Z'), ['📚 Dana added a book']); // the hint comes once
});

test('someone who keeps adding does not put it off for more than half an hour', async () => {
  for (let m = 10; m < 45; m += 2) book(`2026-12-23T10:${m}:00Z`, 'dana');
  assert.equal((await run('2026-12-23T10:45:00Z')).length, 1);
});

test('people, requests and groups, but not hidden books or what the admin does', async () => {
  person('2026-12-23T10:06:00Z', 'Omer');
  book('2026-12-23T10:06:00Z', 'Omer');
  add('lending_requests', '2026-12-23T10:06:00Z', { requester_email: 'dana@example.com', owner_email: 'omer@example.com', book_title: 'Dune' });
  add('lending_requests', '2026-12-23T10:06:00Z', { requester_email: 'dana@example.com', owner_email: ADMIN, book_title: 'Emma' });
  add('lending_groups', '2026-12-23T10:06:00Z', { owner_email: 'dana@example.com', name: 'Readers' });
  book('2026-12-23T10:06:00Z', 'sam', { status: 'personal', extra: { only_me: true } });
  book('2026-12-23T10:06:00Z', 'noa');
  const [message] = await run('2026-12-23T10:15:00Z');
  assert.ok(message.startsWith('• Omer joined Shelf, added a book\n• Dana asked to borrow "Dune", started the group "Readers"\n\n'), message);
});

test('after three messages the rest waits for one summary at 8 pm', async () => {
  for (const h of [11, 12, 13]) {
    book(`2026-12-23T${h}:00:00Z`, 'dana');
    assert.equal((await run(`2026-12-23T${h}:05:00Z`)).length, 1);
  }
  book('2026-12-23T14:00:00Z', 'dana');
  person('2026-12-23T15:00:00Z', 'Omer');
  assert.deepEqual(await run('2026-12-23T17:55:00Z'), []);
  assert.deepEqual(await run('2026-12-23T18:00:00Z'), ['📚 New on Shelf since my last update: 1 new person, 1 book.\n• Dana added a book\n• Omer joined Shelf']);
  book('2026-12-24T09:00:00Z', 'dana');
  assert.equal((await run('2026-12-24T09:05:00Z')).length, 1); // a new day
});

test('when several people a day are active, there is only the summary', async () => {
  for (let d = 17; d < 24; d++) for (const who of ['a', 'b', 'c']) book(`2026-12-${d}T08:00:00Z`, who);
  book('2026-12-23T10:06:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T10:15:00Z'), []);
  assert.equal((await run('2026-12-23T18:00:00Z')).length, 1);
});

test('nothing at night or on Shabbat; it is told afterwards', async () => {
  book('2026-12-23T23:00:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T23:10:00Z'), []);
  assert.equal((await run('2026-12-24T07:00:00Z')).length, 1);
  book('2026-12-25T15:00:00Z', 'dana');
  assert.deepEqual(await run('2026-12-25T15:10:00Z'), []);
  assert.deepEqual(await run('2026-12-26T12:00:00Z'), []);
  assert.equal((await run('2026-12-26T16:00:00Z')).length, 1);
});

test('a message that failed is tried again', async () => {
  book('2026-12-23T10:06:00Z', 'dana');
  failing = true;
  await run('2026-12-23T10:15:00Z');
  failing = false;
  assert.equal((await run('2026-12-23T10:20:00Z')).length, 1);
});

test('"stop updates" and "start updates", for admins only', async () => {
  const entities = createEntities(admin);
  const say = (user, text, payload) => handleAlertReply({ user, contact: { ...tables.whatsapp_contacts[0] }, text, payload }, { entities });
  assert.match((await say(tables.users[0], 'Stop updates.'))[0], /no more updates/);
  book('2026-12-23T10:06:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T10:15:00Z'), []);
  assert.match((await say(tables.users[0], 'להפעיל עדכונים'))[0], /^✓/);
  assert.deepEqual(await run('2026-12-23T10:20:00Z'), []); // from now on only
  assert.match((await say(tables.users[0], '', 'updates:stop'))[0], /no more updates/);
  assert.equal(state().off, true);
  assert.equal(await say(tables.users[1], 'stop updates'), null);
});

test('only admins get it, never an email address, and it fits the template', async () => {
  tables.users[1].full_name = 'dana@example.com';
  book('2026-12-23T10:06:00Z', 'dana');
  assert.match((await run('2026-12-23T10:15:00Z'))[0], /^📚 Someone without a name added a book/);
  tables.users[0].role = 'user';
  book('2026-12-23T10:16:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T10:25:00Z'), []);
  const many = Array.from({ length: 20 }, () => ({ name: 'x'.repeat(99), joined: true, waitlist: false, books: 100, asked: ['y'.repeat(99), 'z'], groups: ['g'.repeat(99)] }));
  for (const lang of ['en', 'he']) {
    assert.ok(updateLine(many, lang).length <= 600, `${lang} ${updateLine(many, lang).length}`);
    assert.ok(updateText(many, lang, { summary: true, hint: true }).length < 1600, lang);
  }
});
