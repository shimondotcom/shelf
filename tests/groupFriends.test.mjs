// A group's admin adds friends who are already on Shelf.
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
    group_invitations: [], notifications: [], notification_queue: [],
  });
});

test('lists friends on Shelf who are not in the group, never with a phone address', async () => {
  const friends = await listed();
  assert.deepEqual(friends.map((f) => [f.id, f.name, f.invited]), [['c1', 'Dana', false], ['c2', 'Omer', false]]);
  assert.deepEqual(friends.map((f) => f.email || ''), [DANA, '']);
  const { in_group } = await as(NOA, 'getFriendsToInvite');
  assert.deepEqual(in_group.map((f) => [f.id, f.name, f.email]), [['c3', 'Ina', 'in@example.com']]);
  await assert.rejects(as(NOA, 'inviteToGroup', { email: 'In@example.com' }), { status: 409 });
  assert.equal(emails.length, 0);
  await assert.rejects(as('in@example.com', 'getFriendsToInvite'), { status: 403 });
});

const wasMember = (user_email, status = 'left') => tables.group_memberships.push({ id: 'old', group_id: 'g', group_name: 'Book Club', user_email, role: 'member', status });
const memberOf = (email) => tables.group_memberships.find((m) => m.user_email === email);

test('a friend is in at once, and told once how to leave', async () => {
  assert.deepEqual(await as(NOA, 'inviteToGroup', { connection_id: 'c1' }), { status: 'added', reached: true });
  assert.equal(memberOf(DANA).status, 'active');
  assert.equal(memberOf(DANA).role, 'member');
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, DANA);
  assert.match(emails[0].subject, /Noa added you to Book Club/);
  assert.match(emails[0].html, /You can leave at any time/);
  assert.match(emails[0].html, /Nobody has added books yet[^]*Scan 5 of your books and get the group started/);
  assert.deepEqual(tables.notifications.map((n) => [n.recipient_email, n.type]), [[DANA, 'group_added']]);
  assert.equal(tables.group_invitations.length, 0);
  assert.deepEqual((await listed()).map((f) => f.name), ['Omer']);
  await assert.rejects(as(NOA, 'inviteToGroup', { connection_id: 'c1' }), { status: 409 });
  assert.equal(emails.length, 1);
});

test('the email says how many books there are, and asks only people with none of their own', async () => {
  const book = (id, owner_email, status = 'available') => ({ id, title: id, owner_email, status });
  tables.books = [book('b1', NOA), book('b2', NOA), book('b3', NOA, 'checked_out'), book('b4', DANA)];
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  assert.match(emails[0].html, /There are 2 books you can borrow\./);
  assert.doesNotMatch(emails[0].html, /Scan 5/);
});

test('someone with an unanswered invitation can be added, but not after a no', async () => {
  tables.group_invitations.push({ id: 'i1', group_id: 'g', invited_email: DANA, status: 'pending', token: 't1' }, { id: 'i2', group_id: 'g', invited_email: PHONE, status: 'declined', token: 't2' });
  assert.deepEqual((await listed()).map((f) => f.invited), [false, true]);
  assert.equal((await as(NOA, 'inviteToGroup', { connection_id: 'c1' })).status, 'added');
  assert.equal(tables.group_invitations[0].status, 'accepted');
  assert.equal((await as(NOA, 'inviteToGroup', { connection_id: 'c2' })).status, 'invited');
  assert.equal(memberOf(PHONE), undefined);
});

for (const status of ['left', 'removed']) {
  test(`someone who ${status === 'left' ? 'left' : 'was removed'} is asked first`, async () => {
    wasMember(DANA, status);
    assert.deepEqual((await listed()).map((f) => [f.name, f.was_member]), [['Dana', true], ['Omer', false]]);
    assert.deepEqual(await as(NOA, 'inviteToGroup', { connection_id: 'c1' }), { status: 'invited', reached: true });
    assert.equal(memberOf(DANA).status, status);
    assert.equal((await listed())[0].invited, true);
    await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
    assert.equal(emails.length, 1);
    await as(DANA, 'joinLendingGroup', { action: 'accept_invite', token: tables.group_invitations[0].token });
    assert.equal(memberOf(DANA).status, 'active');
  });
}

test('members leave by themselves, on the website or with the button, but never the only admin', async () => {
  await as(NOA, 'inviteToGroup', { connection_id: 'c2' });
  const [noa, dana, omer] = tables.users;
  const { id } = memberOf(PHONE);
  assert.match((await tap(dana, `group:leave:${id}`))[0], /can't find/);
  assert.match((await tap(omer, `group:leave:${id}`))[0], /^Leave Book Club\?.*Reply yes or no\.$/);
  assert.equal(memberOf(PHONE).status, 'active');
  assert.match((await write('u3', 'yes'))[0], /You've left Book Club\. If that was a mistake/);
  assert.equal(memberOf(PHONE).status, 'left');
  assert.match((await tap(omer, `group:leave:${id}`))[0], /already been taken care of/);

  await assert.rejects(as(DANA, 'updateGroupMember', { membership_id: 'm2', action: 'leave' }), { status: 404 });
  await as('in@example.com', 'updateGroupMember', { membership_id: 'm2', action: 'leave' });
  assert.equal(memberOf('in@example.com').status, 'left');
  await assert.rejects(as(noa.email, 'updateGroupMember', { membership_id: 'm1', action: 'leave' }), { status: 409 });
});

test('only the admin\'s own friends can be invited this way', async () => {
  for (const connection_id of ['c4', 'c6', 'nope']) {
    await assert.rejects(as(NOA, 'inviteToGroup', { connection_id }), { status: 404 }, connection_id);
  }
  await assert.rejects(as('in@example.com', 'inviteToGroup', { connection_id: 'c3' }), { status: 403 });
  assert.equal(tables.group_invitations.length, 0);
});

test('a friend from WhatsApp: the number stays private, and the buttons answer', async () => {
  wasMember(PHONE);
  // WhatsApp isn't set up here, so nothing could be sent, and the admin hears so.
  assert.deepEqual(await as(NOA, 'inviteToGroup', { connection_id: 'c2' }), { status: 'invited', reached: false });
  assert.equal(emails.length, 0);
  assert.doesNotMatch(JSON.stringify((await as(NOA, 'getGroupDetail')).invitations), /97254/);

  const [invitation] = tables.group_invitations;
  const [, dana, omer] = tables.users;
  assert.match((await tap(dana, `group:accept:${invitation.id}`))[0], /can't find/);
  assert.match((await tap(omer, `group:accept:${invitation.id}`))[0], /You're in Book Club now\. Nobody has added books yet[^]*\n\nSend me one photo of 5 of your books and get the group started\.$/);
  assert.equal(memberOf(PHONE).status, 'active');
  assert.match((await tap(omer, `group:decline:${invitation.id}`))[0], /already been taken care of/);
  assert.equal(invitation.status, 'accepted');
});

test('after a no, asking again sends nothing', async () => {
  wasMember(DANA);
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  assert.match((await tap(tables.users[1], `group:decline:${tables.group_invitations[0].id}`))[0], /won't join Book Club/);
  assert.equal((await listed())[0].invited, true);
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  assert.equal(emails.length, 1);
  assert.equal(tables.group_invitations.length, 1);
});

test('accepting late does not take away a role someone got meanwhile', async () => {
  wasMember(DANA);
  await as(NOA, 'inviteToGroup', { connection_id: 'c1' });
  Object.assign(memberOf(DANA), { role: 'admin', status: 'active' });
  await as(DANA, 'joinLendingGroup', { action: 'accept_invite', token: tables.group_invitations[0].token });
  assert.equal(memberOf(DANA).role, 'admin');
});

test('a friend who never made an account is listed apart, and invited once by email', async () => {
  const notJoined = async () => (await as(NOA, 'getFriendsToInvite')).not_joined.map((f) => [f.id, f.name, f.invited]);
  tables.connections.push({ id: 'c7', requester_email: 'gone@example.com', recipient_email: NOA, status: 'accepted' });
  assert.deepEqual(await notJoined(), [['c5', 'nobody@example.com', false]]);
  assert.deepEqual(await as(NOA, 'inviteToGroup', { connection_id: 'c5' }), { status: 'invited', reached: true });
  assert.deepEqual(emails.map((e) => e.to), ['nobody@example.com']);
  assert.equal(memberOf('nobody@example.com'), undefined);
  assert.deepEqual(await notJoined(), [['c5', 'nobody@example.com', true]]);
  await as(NOA, 'inviteToGroup', { connection_id: 'c5' });
  assert.equal(emails.length, 1);
  await assert.rejects(as(NOA, 'inviteToGroup', { connection_id: 'c7' }), { status: 404 });
  // A disabled account isn't someone who hasn't joined.
  tables.users.push({ id: 'u7', email: 'nobody@example.com', disabled: true });
  assert.deepEqual(await notJoined(), []);
});

test('the QR code page gets the group\'s link, name and photo, for members too, and follows a new link', async () => {
  Object.assign(tables.lending_groups[0], { join_link_active: true, extra: { photo_url: 'https://example.com/p.jpg' } });
  const { url, group } = await as(NOA, 'getInviteLink');
  assert.match(url, /\/join\/[A-Z2-9]{8}$/);
  assert.deepEqual(group, { name: 'Book Club', photo_url: 'https://example.com/p.jpg' });
  assert.equal((await as(NOA, 'getInviteLink')).url, url);
  assert.equal((await as('in@example.com', 'getInviteLink')).url, url);
  await assert.rejects(as(DANA, 'getInviteLink'), { status: 403 });
  await assert.rejects(as('in@example.com', 'updateLendingGroup', { members_share: true }), { status: 403 });
  await as(NOA, 'updateLendingGroup', { members_share: false });
  await assert.rejects(as('in@example.com', 'getInviteLink'), { status: 403 });
  assert.equal((await as('in@example.com', 'getGroupDetail')).group.members_share, false);
  assert.equal((await as(NOA, 'getInviteLink')).url, url);

  await as(NOA, 'updateLendingGroup', { regenerate_link: true });
  assert.notEqual((await as(NOA, 'getInviteLink')).url, url);
  await as(NOA, 'updateLendingGroup', { join_link_active: false });
  await assert.rejects(as(NOA, 'getInviteLink'), { status: 409 });
});

test('whoever runs Shelf gets any group\'s link without joining it, unless the link is off', async () => {
  Object.assign(tables.lending_groups[0], { join_link_active: true, extra: {} });
  await assert.rejects(as(DANA, 'getInviteLink'), { status: 403 });
  tables.users.find((u) => u.email === DANA).role = 'admin';
  const before = JSON.stringify([tables.group_memberships, tables.notifications]);
  const { url } = await as(DANA, 'getInviteLink');
  assert.match(url, /\/join\/[A-Z2-9]{8}$/);
  assert.equal((await as(NOA, 'getInviteLink')).url, url);
  await as(NOA, 'updateLendingGroup', { members_share: false });
  assert.equal((await as(DANA, 'getInviteLink')).url, url);
  assert.equal(JSON.stringify([tables.group_memberships, tables.notifications]), before);
  await as(NOA, 'updateLendingGroup', { join_link_active: false });
  await assert.rejects(as(DANA, 'getInviteLink'), { status: 409 });
});

// What they write, with their account as it is now.
const write = (id, text, lang = 'en') => handleAlertReply({ user: fresh(id), contact: { lang }, text }, { entities: createEntities(admin) });
const fresh = (id) => { const { extra, ...u } = tables.users.find((x) => x.id === id); return { ...extra, ...u }; };

test('a tap by accident: only a yes to his question leaves, and only as the next message', async () => {
  await as(NOA, 'inviteToGroup', { connection_id: 'c2' });
  const { id } = memberOf(PHONE);
  const ask = () => tap(fresh('u3'), `group:leave:${id}`);
  await ask();
  assert.match((await write('u3', 'no'))[0], /still in Book Club/);
  assert.equal(await write('u3', 'yes'), null);
  await ask();
  assert.equal(await write('u3', 'who has Dune?'), null);
  assert.equal(await write('u3', 'yes'), null);
  assert.equal(memberOf(PHONE).status, 'active');
  await ask();
  assert.match((await write('u3', 'sí', 'es'))[0], /deshacer/);
  assert.equal(memberOf(PHONE).status, 'left');
  assert.match((await write('u3', 'deshacer', 'es'))[0], /Estás de nuevo en Book Club/);
  assert.equal(memberOf(PHONE).status, 'active');
});

test('whoever left by mistake says so and is back in, but nobody an admin removed', async () => {
  const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
  wasMember(PHONE);
  const row = memberOf(PHONE);
  const leave = (h) => Object.assign(row, { status: 'left', extra: { ...row.extra, left_at: ago(h) } });
  for (const said of ["I didn’t mean to leave it", 'Restore my access', 'restore account access', 'I left by mistake', 'please add me back', 'rejoin', 'לא התכוונתי לצאת', 'יצאתי בטעות']) {
    leave(20);
    assert.match((await write('u3', said))?.[0] || said, /back in Book Club/);
    assert.equal(row.status, 'active');
  }
  // "Undo" can be about anything, so only right after, and when nothing came after it.
  leave(20);
  assert.equal(await write('u3', 'undo'), null);
  leave(0.1);
  tables.users[2].extra = { agent_state: { last_added: { at: Date.now(), books: [] } } };
  assert.equal(await write('u3', 'undo'), null);
  tables.users[2].extra = {};
  assert.match((await write('u3', 'Oops, that was a mistake'))[0], /back in Book Club/);
  leave(24 * 8);
  assert.equal(await write('u3', 'I didn’t mean to leave it'), null);
  leave(1);
  row.status = 'removed';
  assert.equal(await write('u3', 'I didn’t mean to leave it'), null);
  assert.equal(row.status, 'removed');
});
