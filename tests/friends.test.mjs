// Friend requests need a yes; personal invite links connect at once.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
delete process.env.TWILIO_ACCOUNT_SID;

const tables = {};
const emails = [];
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String((k.startsWith('extra->>') ? row.extra?.[k.slice(8)] ?? row[k.slice(8)] : row[k]) ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const body = init.body ? JSON.parse(init.body) : null;
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(body); return json({ id: 'e' }); }
  const name = url.pathname.split('/').pop();
  const rows = (tables[name] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handlers } = await import('../server/registry.js');
const { joinByCode } = await import('../server/shared/invites.js');
setRegistry(handlers);

const NOA = 'noa@example.com';
const DANA = 'dana@example.com';
const EVE = 'eve@example.com';
const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
const connections = async (email) => (await as(email, 'getMyConnections')).connections;
const books = async (email) => ((await as(email, 'getFriendBooks')).books || []).map((b) => b.title);

beforeEach(() => {
  emails.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, {
    users: [
      { id: 'u1', email: NOA, full_name: 'Noa', extra: { dewey_code: 'ABCDEFG2' } },
      { id: 'u2', email: DANA, full_name: 'Dana' },
      { id: 'u3', email: EVE, full_name: 'Eve' },
    ],
    libraries: [{ id: 'l1', owner_email: NOA, owner_name: 'Noa', name: 'Home' }, { id: 'l2', owner_email: DANA, owner_name: 'Dana', name: 'Home' }],
    books: [{ id: 'b1', title: 'Dune', status: 'available', owner_email: NOA, library_id: 'l1' }, { id: 'b2', title: 'Emma', status: 'available', owner_email: DANA, library_id: 'l2' }],
    connections: [], notifications: [],
  });
});

test('adding someone shares nothing until they accept', async () => {
  assert.equal((await as(EVE, 'addConnection', { recipient_email: 'Dana@example.com' })).status, 'requested');
  assert.equal(tables.connections[0].status, 'pending');
  assert.deepEqual(await books(EVE), []);
  assert.deepEqual(await books(DANA), []);
  assert.equal(tables.notifications[0].recipient_email, DANA);
  assert.equal(emails.length, 1);
  assert.match(emails[0].subject, /Eve wants to be your friend/);

  const [request] = await connections(DANA);
  assert.equal(request.requester_name, 'Eve');
  for (const other of [EVE, NOA]) {
    await assert.rejects(as(other, 'respondFriendRequest', { connection_id: request.id, action: 'accept' }), { status: 404 });
  }
  assert.equal((await as(DANA, 'respondFriendRequest', { connection_id: request.id, action: 'accept' })).status, 'accepted');
  assert.deepEqual(await books(EVE), ['Emma']);
  assert.equal(tables.notifications.at(-1).recipient_email, EVE);
});

test('a no is final for whoever asked, and they are not told', async () => {
  await as(EVE, 'addSuggestedFriend', { user_id: 'u2' });
  const id = tables.connections[0].id;
  assert.equal((await as(DANA, 'respondFriendRequest', { connection_id: id, action: 'decline' })).status, 'declined');
  assert.equal((await connections(DANA)).length, 0);
  const [seen] = await connections(EVE);
  assert.equal(seen.status, 'pending');
  assert.equal(seen.recipient_email, '', 'a suggested person keeps their address private');

  await as(EVE, 'removeConnection', { connectionId: id });
  assert.equal((await as(EVE, 'addSuggestedFriend', { user_id: 'u2' })).status, 'waiting');
  assert.equal(emails.length, 1);
  // Dana can still change her mind.
  assert.equal((await as(DANA, 'addConnection', { recipient_email: EVE })).status, 'requested');
  assert.equal(tables.connections.length, 1);
  assert.equal(tables.connections[0].requester_email, DANA);
});

test('two people who ask each other are friends', async () => {
  await as(EVE, 'addConnection', { recipient_email: DANA });
  assert.equal((await as(DANA, 'addConnection', { recipient_email: EVE })).status, 'accepted');
  assert.equal(tables.connections.length, 1);
  assert.equal(tables.connections[0].status, 'accepted');
});

test('lending a book to someone does not open their shelf', async () => {
  await as(NOA, 'lendBook', { book_id: 'b1', borrower_name: 'Dana', borrower_email: DANA, due_date: '2027-02-01' });
  assert.equal(tables.books[0].status, 'checked_out');
  assert.equal(tables.connections[0].status, 'pending');
  assert.deepEqual(await books(NOA), []);
});

test('existing friends stay friends, and an invite link connects at once', async () => {
  tables.connections.push({ id: 'c1', status: 'accepted', requester_email: NOA, recipient_email: DANA });
  assert.equal((await as(NOA, 'addConnection', { recipient_email: DANA })).alreadyExists, true);
  assert.equal(emails.length, 0);
  const db = createEntities(admin);
  const joined = await joinByCode(db, tables.users[2], 'ABCDEFG2');
  assert.equal(joined.kind, 'friend');
  assert.equal(tables.connections.at(-1).status, 'accepted');
});

test('someone with a foreign number who joins a local group is probably there', async () => {
  const db = createEntities(admin);
  const people = ['+972541111111', '+972542222222', '+447700900000', '+17185550100'].map((phone_number, i) => ({ id: `z${i}`, email: `z${i}@example.com`, phone_number, extra: {} }));
  tables.users.push(...people);
  tables.lending_groups = [{ id: 'g', name: 'TLV', join_link_active: true, extra: { dewey_code: 'GRPABCD2' } }];
  tables.group_memberships = people.slice(0, 3).map((u) => ({ id: `m${u.id}`, group_id: 'g', user_email: u.email, status: 'active', role: 'member', extra: {} }));
  assert.equal((await joinByCode(db, people[3], 'GRPABCD2')).kind, 'group');
  // At night in Israel but not in New York, the hour speaks against it.
  const hour = new Date().getUTCHours();
  if (hour >= 5 && hour < 21) assert.equal(people[3].extra.zone_guess, 'Asia/Jerusalem');
});

test('a friend who never made an account can be invited, at most once a week', async () => {
  const GONE = 'gone@example.com';
  tables.connections.push({ id: 'c1', status: 'accepted', requester_email: NOA, recipient_email: GONE, extra: {} },
    { id: 'c2', status: 'accepted', requester_email: NOA, recipient_email: DANA });
  assert.deepEqual((await connections(NOA)).map((c) => [c.id, !!c.not_joined]), [['c1', true], ['c2', false]]);
  const add = (body) => as(NOA, 'addConnection', { recipient_email: 'Gone@example.com', ...body });
  assert.deepEqual(await add(), { status: 'accepted', alreadyExists: true, not_joined: true, invited: false });
  assert.equal(emails.length, 0);
  assert.equal((await add({ invite: true })).invited, true);
  assert.deepEqual(emails.map((e) => e.to), [GONE]);
  assert.equal((await add({ invite: true })).invited, true);
  assert.equal(emails.length, 1);
  assert.equal(tables.connections.length, 2);
  // Someone who unsubscribed gets nothing, and the page says so.
  tables.connections[0].extra = {};
  tables.email_preferences = [{ id: 'p', email: GONE, marketing_unsubscribed: true }];
  assert.equal((await add({ invite: true })).failed, true);
  assert.equal(emails.length, 1);
  // A friend with an account is simply connected.
  assert.equal((await as(NOA, 'addConnection', { recipient_email: DANA, invite: true })).not_joined, undefined);
  assert.equal(emails.length, 1);
});
