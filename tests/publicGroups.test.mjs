// Public groups (functions/shared/publicGroups.ts) and what Dewey says to people who don't know
// anyone on Shelf (server/agent/publicGroups.js), on an in-memory database.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js');
const { cityOf, isOpen, joinPublicGroup, publicGroups, setPublic } = await import('../server/shared/publicGroups.js');
const { groupInvite } = await import('../server/shared/invites.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { readCommand } = await import('../server/agent/invite.js');
const { KNOWS_NOBODY } = await import('../server/agent/publicGroups.js');
const { handleMessage } = await import('../server/agent/conversation.js');

const DAY = 24 * 3600 * 1000;
function table(rows = []) {
  let n = 0;
  const hit = (v, want) => (want?.$in ? want.$in.includes(v) : want && typeof want === 'object' && '$ne' in want ? (v ?? null) !== want.$ne : v === want);
  return {
    rows,
    filter: async (q) => rows.filter((r) => Object.entries(q).every(([k, v]) => hit(r[k], v))),
    list: async () => [...rows], get: async (id) => rows.find((r) => r.id === id),
    create: async (d) => { const r = { id: `new${++n}`, ...d }; rows.push(r); return r; },
    update: async (id, d) => Object.assign(rows.find((r) => r.id === id), d),
    delete: async (id) => { rows.splice(rows.findIndex((r) => r.id === id), 1); },
  };
}
const lib = (id, address, lat, lng) => ({ id: `l-${id}`, owner_email: `${id}@x.com`, address, lat, lng });
const JLM = { name: 'Jerusalem', lat: 31.77, lng: 35.21 };
const member = (group_id, id, role = 'member', status = 'active') => ({ id: `${group_id}-${id}`, group_id, group_name: { private: 'Hidden Club' }[group_id] || group_id, user_email: `${id}@x.com`, user_name: id, role, status, joined_at: '2026-01-01' });

let db;
beforeEach(() => {
  globalThis.fetch = async (url) => {
    const asked = new URL(url).searchParams.get('address') || '';
    const place = (name, lat, lng) => ({ types: ['locality'], address_components: [{ long_name: name, short_name: name, types: ['locality'] }], geometry: { location: { lat, lng } } });
    const r = /jerusalem|ירושלים/i.test(asked) ? place('Jerusalem', 31.77, 35.21) : /tel aviv/i.test(asked) ? place('Tel Aviv', 32.08, 34.78) : null;
    return Response.json({ status: r ? 'OK' : 'ZERO_RESULTS', results: r ? [r] : [] });
  };
  db = {
    User: table(['new', 'sam', 'ari', 'tlv'].map((id) => ({ id, email: `${id}@x.com`, full_name: id === 'new' ? 'Dana Levi' : `Secret ${id}` }))),
    Library: table([lib('new', 'Baka, Jerusalem', 31.75, 35.22), lib('sam', 'Jerusalem', 31.77, 35.21), lib('tlv', 'Tel Aviv', 32.08, 34.78)]),
    Book: table([{ id: 'b', title: 'Dune', status: 'available', owner_email: 'sam@x.com', created_date: '1' }]),
    LendingGroup: table([
      { id: 'jlm', name: 'Jerusalem Readers', owner_email: 'sam@x.com', join_link_active: true, city: JLM },
      { id: 'tlv', name: 'TLV Swap', owner_email: 'tlv@x.com', join_link_active: true, city: { name: 'Tel Aviv', lat: 32.08, lng: 34.78 } },
      { id: 'private', name: 'Hidden Club', owner_email: 'sam@x.com', join_link_active: true },
    ]),
    GroupMembership: table([member('jlm', 'sam', 'admin'), member('tlv', 'tlv', 'admin'), member('private', 'sam', 'admin'), member('private', 'ari')]),
    Connection: table(), Notification: table(), NotificationQueue: table(), ShelfPartner: table(), WhatsappLink: table(), WhatsappContact: table(), WhatsappAlert: table(),
  };
});
const api = () => ({ asServiceRole: { entities: db } });
const user = (id) => db.User.rows.find((u) => u.id === id);

test('the city of an area', () => {
  assert.deepEqual(['Baka, Jerusalem', 'Jerusalem', 'Park Slope, Brooklyn, NY', 'Springfield, IL', ''].map(cityOf), ['Jerusalem', 'Jerusalem', 'Brooklyn, NY', 'Springfield, IL', '']);
});

test('people find public groups, nearest first, and never a private one or who is in them', async () => {
  const list = await publicGroups(db, user('new'));
  assert.deepEqual(list.map((g) => [g.name, g.city, g.members, g.books, g.joined]), [['Jerusalem Readers', 'Jerusalem', 1, 1, false], ['TLV Swap', 'Tel Aviv', 1, 0, false]]);
  assert.doesNotMatch(JSON.stringify(list), /Secret|x\.com|Hidden|3[0-9]\.\d/);
});

test('joining: only a public one, and not after being removed or with the link off', async () => {
  assert.equal((await joinPublicGroup(db, user('new'), 'private')).kind, 'closed');
  assert.equal((await joinPublicGroup(db, user('new'), 'nope')).kind, 'closed');
  assert.equal((await joinPublicGroup(db, user('new'), 'jlm')).kind, 'group');
  assert.ok(db.GroupMembership.rows.some((m) => m.group_id === 'jlm' && m.user_email === 'new@x.com' && m.role === 'member'));
  db.GroupMembership.rows.push(member('tlv', 'new', 'member', 'removed'));
  assert.equal((await joinPublicGroup(db, user('new'), 'tlv')).kind, 'removed');
  assert.ok(!(await publicGroups(db, user('new'))).some((g) => g.id === 'tlv'));
  await db.LendingGroup.update('jlm', { join_link_active: false });
  assert.equal((await joinPublicGroup(db, user('ari'), 'jlm')).kind, 'closed');
});

test('a group with members opens 3 days after they are told, once', async () => {
  const now = Date.now();
  const group = () => db.LendingGroup.rows.find((g) => g.id === 'private');
  const r = await setPublic(api(), group(), user('sam'), 'Baka, Jerusalem', 'en', now);
  assert.deepEqual([r.told, r.city.name, isOpen(group(), now), isOpen(group(), now + 3 * DAY)], [1, 'Jerusalem', false, true]);
  assert.deepEqual(db.Notification.rows.map((n) => [n.recipient_email, n.type]), [['ari@x.com', 'group_public']]);
  assert.equal((await joinPublicGroup(db, user('new'), 'private')).kind, 'closed');
  await setPublic(api(), group(), user('sam'), null);
  assert.equal(isOpen(group(), now + 9 * DAY), false);
  await setPublic(api(), group(), user('sam'), 'Jerusalem', 'en', now + DAY);
  assert.equal(db.Notification.rows.length, 1); // on and off again tells nobody twice
  assert.equal(isOpen(group(), now + 2 * DAY), false); // but still waits
  assert.deepEqual(await setPublic(api(), group(), user('sam'), 'Atlantis'), { error: 'not_found' });
});

function chat(id, { classify = () => ({ intent: 'other' }), state = { lang: 'en', updated_at: new Date().toISOString() } } = {}) {
  const real = inviteDeps(db);
  const deps = {
    ...real,
    startGroup: async (u, name) => {
      const g = await db.LendingGroup.create({ name, owner_email: u.email, join_link_active: true });
      await db.GroupMembership.create({ ...member(g.id, u.id, 'admin'), id: `m-${g.id}`, joined_at: '2026-02-02' });
      return { id: g.id, name, ...(await groupInvite(db, g, u.lang)) };
    },
    classify: async (t) => ({ title: '', place: '', group_name: '', ...classify(t) }),
    nearby: async () => ({ area: '', alone: true, people: [] }),
    myArea: async (u) => db.Library.rows.find((l) => l.owner_email === u.email)?.address || '',
    setArea: async (u) => { db.Library.rows.push(lib(u.id, 'Jerusalem', 31.77, 35.21)); return { area: 'Jerusalem' }; },
    street: { all: async () => [{ id: 's1', lat: 31.77, lng: 35.2 }, { id: 's2', lat: 31.78, lng: 35.21 }, { id: 's3', lat: 32.08, lng: 34.78 }] },
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
  };
  return { state: () => state, say: async (text) => (await handleMessage({ user: user(id), text }, deps)).replies };
}
const inGroup = (id, email) => db.GroupMembership.rows.some((m) => m.group_id === id && m.user_email === email && m.status === 'active');

test('"I don\'t know anyone": the group of their city, only after a yes, even when the model fails', async () => {
  const c = chat('new', { classify: () => { throw new Error('down'); } });
  const [offer] = await c.say('What friends??? I don’t know anyone!');
  assert.match(offer, /Jerusalem Readers, with 1 member\. They have 1 book[^]*names and books\.[^]*2 street bookcases[^]*Do you want to join\?$/);
  assert.doesNotMatch(offer, /invite|Secret/);
  assert.equal(inGroup('jlm', 'new@x.com'), false);
  assert.match((await c.say('yes please'))[0], /You're in Jerusalem Readers, with 2 members/);
  assert.equal(inGroup('jlm', 'new@x.com'), true);
});

test('a no, or another subject, joins nothing, also when a yes comes later', async () => {
  const c = chat('new');
  await c.say('readers near me');
  assert.deepEqual(await c.say('no thanks'), ['No problem!']);
  await c.say('readers near me');
  await c.say('thanks');
  await c.say('yes');
  assert.equal(inGroup('jlm', 'new@x.com'), false);
});

test('where they are comes first, and with no group there he offers to start a public one', async () => {
  db.Library.rows.splice(0, 1);
  db.LendingGroup.rows.shift();
  const c = chat('new', { classify: () => ({ intent: 'find_readers' }) });
  assert.match((await c.say('Can you connect me to people in my area?'))[0], /What neighborhood or town/);
  const [offer] = await c.say('Jerusalem');
  assert.match(offer, /^✓ Got it[^]*new around Jerusalem[^]*Jerusalem Readers\. You'd run it[^]*Shall I start it\?$/);
  const [done, message] = await c.say('sure');
  assert.match(done, /^✓ Jerusalem Readers is public\./);
  assert.match(message, /Jerusalem Readers[^]*\/join\//);
  const group = db.LendingGroup.rows.find((g) => g.name === 'Jerusalem Readers');
  assert.ok(isOpen(group) && inGroup(group.id, 'new@x.com'));
});

test('looking up the public groups, and joining by number', async () => {
  const c = chat('new');
  const [list] = await c.say('what groups are there?');
  assert.match(list, /1\. Jerusalem Readers \(Jerusalem\): 1 member, 1 book\n2\. TLV Swap \(Tel Aviv\): 1 member, 0 books/);
  assert.doesNotMatch(list, /Hidden/);
  await c.say('2');
  assert.deepEqual([inGroup('tlv', 'new@x.com'), inGroup('jlm', 'new@x.com')], [true, false]);
});

test('an admin makes a group public in the chat after a yes, and nobody else can', async () => {
  assert.match((await chat('ari').say('make Hidden Club public'))[0], /Only an admin/);
  const c = chat('sam');
  assert.match((await c.say('make Hidden Club public'))[0], /Anyone around Jerusalem can then find it[^]*3 days later/);
  assert.equal(db.LendingGroup.rows[2].city, undefined);
  assert.match((await c.say('yes'))[0], /in 3 days Hidden Club opens/);
  assert.match((await c.say('make Hidden Club private'))[0], /is private/);
  assert.equal(db.LendingGroup.rows[2].city, null);
});

test('a new group is private, and one message opens it', async () => {
  const c = chat('new');
  assert.match((await c.say('start a group for Jerusalem Friends'))[0], /It's private[^]*"make it public"/);
  assert.match((await c.say('make it public'))[0], /^Make Jerusalem Friends public\?/);
  assert.match((await c.say('yes'))[0], /^✓ Jerusalem Friends is public/);
});

test('reading what they write', () => {
  for (const t of ["I don't know anyone here", 'But I don’t know anyone who is using shelf', "I don't know anyone, I just moved", 'אני לא מכיר כאן אף אחד']) assert.ok(KNOWS_NOBODY.test(t), t);
  for (const t of ["I don't know anyone's address", "I don't know anything about it", 'I know someone here']) assert.ok(!KNOWS_NOBODY.test(t), t);
  assert.deepEqual(readCommand('make it public'), { type: 'group_public', name: '', on: true });
  assert.equal(readCommand('public groups').type, 'groups');
  assert.equal(readCommand('groups').type, 'people');
  assert.equal(readCommand('קוראים לידי').type, 'city');
});
