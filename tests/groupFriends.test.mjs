// A group's admin invites friends who are already on Shelf.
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
  const have = String(row[k] ?? row.extra?.[k.replace('extra->>', '')] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const body = init.body ? JSON.parse(init.body) : null;
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(body); return json({ id: 'e' }); }
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handlers } = await import('../server/registry.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
setRegistry(handlers);

const NOA = 'noa@example.com';
const DANA = 'dana@example.com';
const PHONE = '972541234567@phone.shelf.is';
const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, { group_id: 'g', ...body }, { actorEmail })).data;
const listed = async () => (await as(NOA, 'getFriendsToInvite')).friends;
const tap = (user, payload) => handleAlertReply({ user, contact: { lang: 'en' }, payload }, { entities: createEntities(admin) });

beforeEach(() => {
  emails.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  const friend = (id, a, b, status = 'accepted') => ({ id, requester_email: a, recipient_email: b, status });
  Object.assign(tables, {
    users: [
      { id: 'u1', email: NOA, full_name: 'Noa' }, { id: 'u2', email: DANA, full_name: 'Dana' },
      { id: 'u3', email: PHONE, full_name: 'Omer' }, { id: 'u4', email: 'in@example.com', full_name: 'Ina' },
      { id: 'u5', email: 'asked@example.com', full_name: 'Asked' }, { id: 'u6', email: 'eve@example.com', full_name: 'Eve' },
    ],
    connections: [
      friend('c1', NOA, 'Dana@example.com'), friend('c2', PHONE, NOA), friend('c3', NOA, 'in@example.com'),
      friend('c4', NOA, 'asked@example.com', 'pending'), friend('c5', NOA, 'nobody@example.com'), friend('c6', 'eve@example.com', DANA),
    ],
    lending_groups: [{ id: 'g', name: 'Book Club' }],
    group_memberships: [
      { id: 'm1', group_id: 'g', user_email: NOA, role: 'admin', status: 'active' },
      { id: 'm2', group_id: 'g', user_email: 'in@example.com', role: 'member', status: 'active' },
    ],
    group_invitations: [], notifications: [],
  });
});

test('lists friends on Shelf who are not in the group, without addresses', async () => {
  const friends = await listed();
  assert.deepEqual(friends.map((f) => [f.id, f.name, f.invited]), [['c1', 'Dana', false], ['c2', 'Omer', false]]);
  assert.doesNotMatch(JSON.stringify(friends), /@/);
  await assert.rejects(as('in@example.com', 'getFriendsToInvite'), { status: 403 });
});

test('inviting a friend tells them once, and they join only by accepting', async () => {
  assert.deepEqual(await as(NOA, 'inviteToGroup', { connection_id: 'c1' }), { status: 'invited', reached: true });
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, DANA);
  assert.deepEqual(tables.notifications.map((n) => [n.recipient_email, n.type, n.message]), [[DANA, 'group_invite', 'Noa invited you to join Book Club.']]);
  assert.equal(tables.group_memberships.length, 2);
  assert.equal((await listed())[0].invited, true);

  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  assert.equal(emails.length, 1);
  assert.equal(tables.group_invitations.length, 1);

  const { token } = tables.group_invitations[0];
  await as(DANA, 'joinLendingGroup', { action: 'accept_invite', token });
  assert.equal(tables.group_memberships.at(-1).user_email, DANA);
  assert.deepEqual((await listed()).map((f) => f.name), ['Omer']);
});

test('only the admin\'s own friends can be invited this way', async () => {
  for (const connection_id of ['c4', 'c5', 'c6', 'nope']) {
    await assert.rejects(as(NOA, 'inviteToGroup', { connection_id }), { status: 404 }, connection_id);
  }
  await assert.rejects(as('in@example.com', 'inviteToGroup', { connection_id: 'c3' }), { status: 403 });
  assert.equal(tables.group_invitations.length, 0);
});

test('a friend from WhatsApp: the number stays private, and the buttons answer', async () => {
  // WhatsApp isn't set up here, so nothing could be sent, and the admin hears so.
  assert.deepEqual(await as(NOA, 'inviteToGroup', { connection_id: 'c2' }), { status: 'invited', reached: false });
  assert.equal(emails.length, 0);
  assert.doesNotMatch(JSON.stringify((await as(NOA, 'getGroupDetail')).invitations), /97254/);

  const [invitation] = tables.group_invitations;
  const [, dana, omer] = tables.users;
  assert.match((await tap(dana, `group:accept:${invitation.id}`))[0], /can't find/);
  assert.match((await tap(omer, `group:accept:${invitation.id}`))[0], /You're in Book Club now/);
  assert.equal(tables.group_memberships.at(-1).user_email, PHONE);
  assert.match((await tap(omer, `group:decline:${invitation.id}`))[0], /already been taken care of/);
  assert.equal(invitation.status, 'accepted');
});

test('after a no, asking again sends nothing', async () => {
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  assert.match((await tap(tables.users[1], `group:decline:${tables.group_invitations[0].id}`))[0], /won't join Book Club/);
  assert.equal((await listed())[0].invited, true);
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  assert.equal(emails.length, 1);
  assert.equal(tables.group_invitations.length, 1);
});

test('accepting late does not take away a role someone got meanwhile', async () => {
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  tables.group_memberships.push({ id: 'm3', group_id: 'g', user_email: DANA, role: 'admin', status: 'active' });
  await as(DANA, 'joinLendingGroup', { action: 'accept_invite', token: tables.group_invitations[0].token });
  assert.equal(tables.group_memberships.at(-1).role, 'admin');
});
