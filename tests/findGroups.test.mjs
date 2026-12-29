// Groups people can find and ask to join (functions/shared/findGroups.ts), on the website and
// through Dewey (server/agent/strangers.js), on an in-memory database.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
process.env.GOOGLE_MAPS_API_KEY = 'test';
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC', TWILIO_AUTH_TOKEN: 't' });

const tables = {};
const emails = [];
const sent = [];
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const name = k.replace(/^extra->>?/, '');
  const have = row[name] ?? row.extra?.[name] ?? null;
  if (v === 'not.is.null') return have !== null;
  if (v === 'is.null') return have === null;
  if (v.startsWith('eq.')) return String(have ?? '') === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(have));
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(JSON.parse(init.body)); return json({ id: 'e' }); }
  if (url.host === 'maps.googleapis.com') {
    const place = (name, lat, lng) => ({ types: ['locality'], address_components: [{ long_name: name, short_name: name, types: ['locality'] }], geometry: { location: { lat, lng } } });
    const r = /jerusalem/i.test(url.searchParams.get('address')) ? place('Jerusalem', 31.77, 35.21) : null;
    return json({ status: r ? 'OK' : 'ZERO_RESULTS', results: r ? [r] : [] });
  }
  if (url.host.includes('twilio')) {
    if (url.host.startsWith('content')) return json(init.method === 'POST' ? { sid: JSON.parse(init.body).friendly_name } : { contents: [] });
    sent.push(Object.fromEntries(new URLSearchParams(String(init.body))));
    return json({ sid: `SM${sent.length}` });
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body, { extra: { ...r.extra, ...body.extra } })); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handlers } = await import('../server/registry.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { readCommand } = await import('../server/agent/invite.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { cityOf, cleanWords } = await import('../server/shared/findGroups.js');
setRegistry(handlers);
const db = createEntities(admin);

const [SAM, NEW, ARI] = ['sam@x.com', 'new@x.com', 'ari@x.com'];
const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
const list = async (who = NEW) => (await as(who, 'findGroups')).groups;
const ask = (id = 'jlm', message = 'I live in Baka', who = NEW) => as(who, 'findGroups', { action: 'ask', group_id: id, message });
const member = (group_id, email, role = 'member', status = 'active') => ({ id: `${group_id}-${email}`, group_id, group_name: group_id, user_email: email, user_name: 'Secret Name', role, status, joined_at: '2026-01-01' });

beforeEach(() => {
  emails.length = sent.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, {
    users: [{ id: 'sam', email: SAM, full_name: 'Sam' }, { id: 'new', email: NEW, full_name: 'Dana' }, { id: 'ari', email: ARI, full_name: 'Ari' }],
    libraries: [
      { id: 'l1', owner_email: NEW, address: 'Baka, Jerusalem', lat: 31.75, lng: 35.22 }, { id: 'l2', owner_email: SAM, address: 'Jerusalem', lat: 31.77, lng: 35.21 },
    ],
    books: [{ id: 'b', title: 'Secret Book', status: 'available', owner_email: SAM }],
    lending_groups: [
      { id: 'jlm', name: 'Jerusalem Readers', description: 'Secret words', join_link_active: true, join_token: 'secret-token', extra: { city: { name: 'Jerusalem', lat: 31.77, lng: 35.21 } } },
      { id: 'tlv', name: 'TLV Swap', join_link_active: true, extra: { city: { name: 'Tel Aviv', lat: 32.08, lng: 34.78 } } },
      { id: 'nyc', name: 'NYC Readers', join_link_active: true, extra: { city: { name: 'New York', lat: 40.7, lng: -74 } } },
      { id: 'hidden', name: 'Hidden Club', join_link_active: true, extra: {} },
    ],
    group_memberships: [member('jlm', SAM, 'admin'), member('tlv', ARI, 'admin'), member('nyc', ARI, 'admin'), member('hidden', SAM, 'admin')],
    group_join_requests: [], notifications: [], notification_queue: [], whatsapp_links: [], whatsapp_contacts: [], whatsapp_alerts: [],
  });
});

test('reading what they write', () => {
  assert.deepEqual(['Baka, Jerusalem', 'Jerusalem', 'Park Slope, Brooklyn, NY', ''].map(cityOf), ['Jerusalem', 'Jerusalem', 'Brooklyn, NY', '']);
  assert.equal(cleanWords(' Hi,\n see https://evil.example/x or evil.com/login  I live in Baka. '), 'Hi, see or I live in Baka.');
});

test('groups near them, without who is in them or which books, and never a hidden one', async () => {
  const groups = await list();
  assert.deepEqual(groups, [
    { id: 'jlm', name: 'Jerusalem Readers', photo_url: null, city: 'Jerusalem', members: 1, books: 1, asked: false },
    { id: 'tlv', name: 'TLV Swap', photo_url: null, city: 'Tel Aviv', members: 1, books: 0, asked: false },
  ]);
  assert.deepEqual((await list(SAM)).map((g) => g.id), ['tlv']);
});

test('asking lets nobody in: the admin hears once, and a yes tells them', async () => {
  assert.deepEqual(await ask(), { status: 'pending' });
  await ask(); // pressing twice
  assert.equal(tables.group_join_requests.length, 1);
  assert.equal(tables.group_memberships.some((m) => m.user_email === NEW), false);
  assert.deepEqual(tables.notifications.map((n) => [n.recipient_email, n.message]), [[SAM, 'Dana asked to join Jerusalem Readers.']]);
  assert.deepEqual(emails.map((e) => [e.to, e.subject]), [[SAM, 'Dana asked to join Jerusalem Readers']]);
  assert.doesNotMatch(emails[0].html, /Baka|new@x\.com/); // what they wrote stays out of emails
  assert.equal((await list())[0].asked, true);
  const [r] = tables.group_join_requests;
  await assert.rejects(as(ARI, 'respondGroupJoinRequest', { request_id: r.id, action: 'approve' }), { status: 403 });
  await as(SAM, 'respondGroupJoinRequest', { request_id: r.id, action: 'approve' });
  assert.equal(tables.group_memberships.find((m) => m.user_email === NEW).status, 'active');
  assert.equal(r.message, '');
  assert.equal(emails.at(-1).to, NEW);
  assert.match(emails.at(-1).subject, /Sam added you to Jerusalem Readers/);
});

test('a no is quiet: they are not told, and asking again reaches nobody for a month', async () => {
  await ask();
  const [r] = tables.group_join_requests;
  await as(SAM, 'respondGroupJoinRequest', { request_id: r.id, action: 'decline' });
  assert.equal(tables.notifications.filter((n) => n.recipient_email === NEW).length, 0);
  assert.equal((await list())[0].asked, true);
  assert.deepEqual(await ask(), { status: 'pending' });
  assert.equal(tables.group_join_requests.length, 1);
  assert.equal(emails.length, 1);
  r.decided_at = new Date(Date.now() - 31 * 86400000).toISOString();
  await ask();
  assert.equal(tables.group_join_requests.length, 2);
});

test('not into a hidden group, after being removed, without a word or to many at once', async () => {
  await assert.rejects(ask('hidden'), { status: 403 });
  await assert.rejects(ask('nope'), { status: 403 });
  await assert.rejects(ask('jlm', ' https://evil.example '), { status: 400 });
  tables.group_memberships.push(member('jlm', NEW, 'member', 'removed'));
  assert.deepEqual((await list()).map((g) => g.id), ['tlv']);
  await assert.rejects(ask(), { status: 403 });
  for (let i = 0; i < 5; i++) tables.group_join_requests.push({ id: `r${i}`, group_id: `x${i}`, requester_email: NEW, status: 'declined', created_date: new Date().toISOString(), decided_at: new Date().toISOString() });
  await assert.rejects(ask('tlv'), { status: 429 });
  assert.equal(emails.length, 0);
});

test('only an admin lets people find a group, and nobody is messaged about it', async () => {
  await assert.rejects(as(NEW, 'updateLendingGroup', { group_id: 'hidden', city: 'Jerusalem' }), { status: 403 });
  await assert.rejects(as(SAM, 'updateLendingGroup', { group_id: 'hidden', city: 'Nowhere' }), { status: 404 });
  assert.deepEqual(await as(SAM, 'updateLendingGroup', { group_id: 'hidden', city: 'jerusalem' }), { city: 'Jerusalem' });
  assert.equal((await as(SAM, 'getGroupDetail', { group_id: 'hidden' })).group.city, 'Jerusalem');
  assert.ok((await list()).some((g) => g.id === 'hidden'));
  await as(SAM, 'updateLendingGroup', { group_id: 'hidden', city: null });
  assert.ok(!(await list()).some((g) => g.id === 'hidden'));
  assert.equal(emails.length + tables.notifications.length, 0);
});

const onWhatsApp = () => {
  tables.whatsapp_links.push({ id: 'w', user_id: 'sam', phone: '+972540000001' });
  tables.whatsapp_contacts.push({ id: 'c', address: 'whatsapp:+972540000001', sender: 'whatsapp:+12165009420', user_email: SAM, lang: 'en', last_inbound_at: new Date().toISOString() });
};

test('Dewey asks the admin with what they wrote, and the buttons answer', async () => {
  onWhatsApp();
  await ask();
  assert.equal(sent.length, 1);
  const values = JSON.parse(sent[0].ContentVariables);
  assert.deepEqual([values[1], values[2], values[3]], ['Dana', 'Jerusalem Readers', 'I live in Baka']);
  const tap = (user, answer) => handleAlertReply({ user, contact: { lang: 'en' }, payload: `group:${answer}:${values[4]}` }, { entities: db });
  assert.match((await tap(tables.users[2], 'yes'))[0], /can't find that request/);
  assert.match((await tap(tables.users[0], 'yes'))[0], /Dana is in Jerusalem Readers now/);
  assert.match((await tap(tables.users[0], 'no'))[0], /already been taken care of/);
});

function chat(id, intent = 'other', extra = {}) {
  let state = { lang: 'en', updated_at: new Date().toISOString() };
  const recorded = [];
  const deps = {
    ...inviteDeps(db), street: { all: async () => [] }, classify: async () => ({ intent, title: '', place: '', group_name: '', ...extra }),
    loadState: async () => state, saveState: async (_u, s) => { state = s; }, record: async (_u, r) => { recorded.push(r); },
  };
  return { recorded, say: async (text) => (await handleMessage({ user: tables.users.find((u) => u.id === id), text }, deps)).replies.join('\n') };
}

test('someone who knows nobody: the groups near them, one question, and the request', async () => {
  const c = chat('new');
  assert.match(await c.say("I don't know anyone here"), /an admin decides who joins:\n1\. Jerusalem Readers \(Jerusalem\): 1 member, 1 book\n2\. TLV Swap/);
  assert.match(await c.say('1'), /What should the admins of Jerusalem Readers know about you\?/);
  assert.match(await c.say('I live in Baka, on Secret Street, and I love old books'), /^✓ I asked the admins of Jerusalem Readers/);
  assert.equal(tables.group_join_requests[0].message, 'I live in Baka, on Secret Street, and I love old books');
  assert.doesNotMatch(JSON.stringify(c.recorded), /Secret Street/);
  assert.doesNotMatch(await c.say('what groups are there?'), /Jerusalem Readers/); // asked already
});

test('they can change their mind, or turn to something else', async () => {
  const c = chat('new');
  await c.say('what groups are there?');
  await c.say('1');
  assert.equal(await c.say('no'), 'No problem!');
  await c.say('what groups are there?');
  await c.say('1');
  await c.say('what can they see about me?');
  await c.say('I live in Baka');
  assert.equal(tables.group_join_requests.length, 0);
});

test('"let people find it", and what else means that', () => {
  const read = (t) => { const c = readCommand(t); return c?.type === 'findable' ? [c.name, c.on] : c?.type ?? null; };
  for (const t of ['let people find TLV Book Swap', 'Let anyone find TLV Book Swap.', 'make TLV Book Swap public', 'לאפשר למצוא את TLV Book Swap']) assert.deepEqual(read(t), ['TLV Book Swap', true], t);
  for (const t of ["don't let people find TLV Book Swap", 'hide the group TLV Book Swap', 'make TLV Book Swap private']) assert.deepEqual(read(t), ['TLV Book Swap', false], t);
  for (const t of ['let people find my group', 'make it public', 'לאפשר למצוא את הקבוצה שלי']) assert.deepEqual(read(t), ['', true], t);
  assert.equal(read('hide Dune'), null); // a book
});

test('"let people find it": only after a yes, and only by an admin', async () => {
  const sam = chat('sam');
  tables.group_memberships.find((m) => m.group_id === 'hidden').group_name = 'Hidden Club';
  assert.match(await sam.say('let people find Hidden Club'), /^Let people find Hidden Club\?.*city \(Jerusalem\)/);
  assert.equal(tables.lending_groups[3].extra.city ?? null, null);
  assert.match(await sam.say('yes'), /^✓ People can now find Hidden Club/);
  assert.equal(tables.lending_groups[3].extra.city.name, 'Jerusalem');
  assert.match(await sam.say('make Hidden Club private'), /is hidden/);
  assert.equal(tables.lending_groups[3].extra.city, null);
  tables.group_memberships.push({ ...member('jlm', NEW), group_name: 'Jerusalem Readers' });
  assert.match(await chat('new').say('make Jerusalem Readers public'), /Only an admin/);
});
