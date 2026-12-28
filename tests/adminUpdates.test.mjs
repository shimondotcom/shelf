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
    if (!url.pathname.includes('Messages')) return json(init.method === 'POST' ? { sid: 'HX1' } : { contents: [] });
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
const { signupsText, updateLine, updateText } = await import('../server/agent/adminUpdates.js');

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

test('after ten messages the rest waits for one summary at 8 pm', async () => {
  for (let m = 0; m < 10; m++) {
    book(`2026-12-23T1${m < 5 ? 1 : 2}:${m % 5}0:00Z`, 'dana');
    assert.equal((await run(`2026-12-23T1${m < 5 ? 1 : 2}:${m % 5}5:00Z`)).length, 1);
  }
  book('2026-12-23T14:00:00Z', 'dana');
  person('2026-12-23T15:00:00Z', 'Omer');
  assert.deepEqual(await run('2026-12-23T17:55:00Z'), []);
  assert.deepEqual(await run('2026-12-23T18:00:00Z'), ['📚 New on Shelf since my last update: 1 new person, 1 book.\n• Dana added a book\n• Omer joined Shelf']);
  book('2026-12-24T09:00:00Z', 'dana');
  assert.equal((await run('2026-12-24T09:05:00Z')).length, 1); // a new day
});

test('when ten people a day are active, there is only the summary', async () => {
  for (let d = 17; d < 24; d++) for (const who of 'abcdefghij') book(`2026-12-${d}T08:00:00Z`, who);
  book('2026-12-23T10:06:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T10:15:00Z'), []);
  assert.equal((await run('2026-12-23T18:00:00Z')).length, 1);
});

test('a whole group joining on one day does not make it busy', async () => {
  for (const d of [20, 22]) for (let i = 0; i < 12; i++) person(`2026-12-${d}T08:00:00Z`, `p${d}${i}`);
  person('2026-12-23T10:06:00Z', 'Omer');
  assert.match((await run('2026-12-23T10:15:00Z'))[0], /^📚 Omer joined Shelf/);
});

test('people adding things all evening are told until 11 pm, also with a few people every day', async () => {
  for (let d = 18; d < 23; d++) for (const who of 'abc') book(`2026-12-${d}T08:00:00Z`, who);
  for (const who of 'abc') person('2026-12-23T18:10:00Z', who);
  assert.equal((await run('2026-12-23T18:15:00Z')).length, 1);
  for (let i = 0; i < 22; i++) book('2026-12-23T20:50:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T20:55:00Z'), ['📚 Dana added 22 books']);
  book('2026-12-23T20:57:00Z', 'dana');
  assert.deepEqual(await run('2026-12-23T21:05:00Z'), []);
  assert.equal((await run('2026-12-24T05:00:00Z')).length, 1);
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

const idea = (iso, wanted, row = {}) => add('dewey_events', iso, { kind: 'suggestion', user_email: 'dana@example.com', said: 'dana says', wanted, ...row });
const ask = async (iso) => {
  at(iso);
  const before = sent.length;
  await invokeFunction('sendIdeaAsks', {});
  return sent.slice(before);
};
const reply = (user, text, payload) => handleAlertReply({ user, contact: { ...tables.whatsapp_contacts[0] }, text, payload }, { entities: createEntities(admin) });

test('a new idea is asked about once, without who had it', async () => {
  idea('2026-12-23T10:06:00Z', 'Audiobooks');
  idea('2026-12-23T10:07:00Z', 'audiobooks.');
  idea('2026-12-23T10:07:00Z', 'Old idea', { extra: { reviewed: { note: 'Built.' } } });
  idea('2026-12-23T10:08:00Z', 'Old idea');
  idea('2026-12-10T10:08:00Z', 'Long ago');
  const [m, ...more] = await ask('2026-12-23T10:10:00Z');
  assert.equal(more.length, 0);
  const said = JSON.stringify(m);
  assert.match(said, /Audiobooks/);
  assert.doesNotMatch(said, /dana/i);
  assert.equal(tables.dewey_events[0].extra.idea.asked_at, '2026-12-23T10:10:00.000Z');
  assert.deepEqual(await ask('2026-12-23T10:15:00Z'), []);
});

test('an idea waits for the morning, for Shabbat to end, and for a message that failed', async () => {
  idea('2026-12-24T23:00:00Z', 'Audiobooks');
  assert.deepEqual(await ask('2026-12-24T23:05:00Z'), []);
  assert.deepEqual(await ask('2026-12-25T18:00:00Z'), []);
  failing = true;
  assert.deepEqual(await ask('2026-12-26T16:30:00Z'), []);
  assert.equal(tables.dewey_events[0].extra?.idea, undefined);
  failing = false;
  assert.equal((await ask('2026-12-26T16:35:00Z')).length, 1);
});

test('the answer to an idea: a tap, or a yes typed right after it, from an admin only', async () => {
  const [noa, dana] = tables.users;
  const one = idea('2026-12-23T10:06:00Z', 'Audiobooks') && tables.dewey_events[0];
  assert.equal(await reply(noa, 'yes'), null); // nothing was asked
  await ask('2026-12-23T10:10:00Z');
  assert.equal(await reply(dana, '', `idea:yes:${one.id}`), null);
  assert.equal(await reply(dana, 'yes'), null);
  assert.equal(await reply(noa, 'what books are there?'), null);
  assert.match((await reply(noa, 'Yes!'))[0], /^✓ Got it/);
  assert.deepEqual([one.extra.idea.answer, one.extra.idea.by, one.extra.idea.asked_at], ['yes', ADMIN, '2026-12-23T10:10:00.000Z']);
  assert.match((await reply(noa, 'Not now', `idea:no:${one.id}`))[0], /^OK, not now/);
  assert.equal(one.extra.idea.answer, 'no');
  add('dewey_events', '2026-12-23T10:20:00Z', { kind: 'chat', user_email: ADMIN });
  assert.equal(await reply(noa, 'yes'), null); // they have talked about something else since
  one.extra.reviewed = { note: 'Built.' };
  assert.match((await reply(noa, '', `idea:yes:${one.id}`))[0], /already/);
  assert.match((await reply(noa, '', 'idea:yes:nope'))[0], /can't find/);
});

test('no ideas after "stop updates"', async () => {
  await reply(tables.users[0], 'stop updates');
  idea('2026-12-23T10:06:00Z', 'Audiobooks');
  assert.deepEqual(await ask('2026-12-23T10:10:00Z'), []);
});

test('who joined today, or since a day', () => {
  const people = [{ name: 'Omer', at: '2026-12-22T22:30:00Z' }, { name: 'x@example.com', waitlist: true, at: '2026-12-23T08:00:00Z' }, { name: 'Dan', at: '2026-12-20T08:00:00Z' }];
  const q = { zone: 'Asia/Jerusalem', now: new Date('2026-12-23T10:00:00Z') };
  assert.equal(signupsText(people, 'en', q), '📚 2 people joined Shelf today:\n• Omer\n• Someone without a name (on the waitlist)');
  assert.equal(signupsText(people, 'en', { ...q, since: '2026-12-20', to: '2026-12-23' }).split('\n').length, 4);
  assert.match(signupsText(people, 'en', { ...q, since: '2026-12-20', to: '2026-12-20' }), /^📚 1 person joined Shelf on Dec 20:\n• Dan$/);
  assert.equal(signupsText([], 'en', q), 'Nobody new joined Shelf today.');
  // Just after midnight in Israel, "today" by the model's clock is still yesterday.
  assert.match(signupsText(people.slice(0, 1), 'he', { ...q, now: new Date('2026-12-22T22:45:00Z'), since: '2026-12-22' }), /היום:\n• Omer$/);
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
