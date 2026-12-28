// Invite-only Shelf (functions/shared/inviteOnly.ts): who gets in, and that nothing changes
// while INVITE_ONLY_SINCE is empty.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
delete process.env.INVITE_ONLY_SINCE;

// Stand-in for Supabase, for calls through the API: the bearer token is the person's email.
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
let account = null;
globalThis.fetch = async (input, init = {}) => {
  const url = String(input.url || input);
  if (url.includes('/auth/v1/user')) return json({ id: 'a', email: account.email });
  if (url.includes('/rest/v1/users')) return json(account ? [account] : []);
  return json([]);
};

const { isInviteOnly, isWaiting, INVITES } = await import('../src/lib/inviteOnly.js');
const { POST } = await import('../api/fn/[name].js');
const { carryOver, invitesLeft, letInByEmail, refill, waiting } = await import('../server/shared/inviteOnly.js');
const { upsertActiveMember } = await import('../server/shared/groups.js');
const { adminStats } = await import('../server/shared/adminStats.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { facts } = await import('../server/agent/explain.js');

const SINCE = '2026-12-01T00:00:00Z';
const OLD = '2026-11-01T00:00:00Z';
const NEW = '2026-12-10T00:00:00Z';
beforeEach(() => { process.env.INVITE_ONLY_SINCE = SINCE; });

function table(rows = []) {
  let n = 0;
  const is = (r, k, v) => (v?.$in ? v.$in.includes(r[k]) : v?.$regex ? String(r[k]).toLowerCase().includes(v.$regex) : r[k] === v);
  return {
    rows,
    filter: async (q) => rows.filter((r) => Object.entries(q).every(([k, v]) => is(r, k, v))).map((r) => ({ ...r })),
    list: async () => [...rows],
    get: async (id) => ({ ...rows.find((r) => r.id === id) }),
    create: async (d) => { const r = { id: `new${++n}`, ...d }; rows.push(r); return r; },
    update: async (id, d) => ({ ...Object.assign(rows.find((r) => r.id === id), d) }),
  };
}

function world() {
  const db = {
    User: table([
      { id: 'sam', email: 'sam@x.com', full_name: 'Sam', dewey_code: 'SAMSAM22', created_date: OLD },
      { id: 'boss', email: 'boss@x.com', full_name: 'Boss', role: 'admin', dewey_code: 'BSSBSS22', created_date: OLD },
      { id: 'dana', email: 'wa-1@phone.shelf.is', full_name: 'Dana', created_date: NEW },
      { id: 'noa', email: 'noa@x.com', full_name: 'Noa', dewey_code: 'NANANA22', created_date: NEW },
    ]),
    Book: table(), Connection: table(), Library: table(), Notification: table(), GroupInvitation: table(),
    LendingGroup: table([{ id: 'g', name: 'Club', owner_email: 'sam@x.com', join_link_active: true, dewey_code: 'GRPGRP33' }]),
    GroupMembership: table(),
  };
  const states = {};
  const kept = [];
  const deps = {
    ...inviteDeps(db), bookPageLink: null,
    loadState: async (u) => states[u.id], saveState: async (u, s) => { states[u.id] = s; }, shelfUrl: () => '',
    record: async (_u, e) => { kept.push(e); },
    identify: async () => { throw new Error('photo read'); },
  };
  const user = (id) => db.User.rows.find((u) => u.id === id);
  const say = async (id, text, extra = {}) => (await handleMessage({ user: { ...user(id) }, text, ...extra }, deps)).replies;
  const useUp = (id, n = INVITES) => { for (let i = 0; i < n; i++) db.User.rows.push({ id: `${id}${i}`, email: `${id}${i}@x.com`, let_in_by: id, let_in_at: NEW, created_date: NEW }); };
  return { db, deps, say, user, kept, useUp };
}

test('the switch: off when empty or not a date, on from its moment', () => {
  const now = Date.parse('2026-12-25T00:00:00Z');
  for (const off of [undefined, '', 'true', '1', '2027-01-01T00:00:00Z']) assert.equal(isInviteOnly(off, now), false, off);
  assert.equal(isInviteOnly(SINCE, now), true);
  const person = (more) => ({ created_date: NEW, ...more });
  assert.equal(isWaiting(person(), SINCE, now), true);
  assert.equal(isWaiting(person(), '', now), false);
  assert.equal(isWaiting(null, SINCE, now), false);
  for (const more of [{ created_date: OLD }, { role: 'admin' }, { let_in_at: NEW }]) assert.equal(isWaiting(person(more), SINCE, now), false);
});

test('switched off, everyone joins as before and no invites are counted', async () => {
  delete process.env.INVITE_ONLY_SINCE;
  const { db, say, user } = world();
  assert.match((await say('dana', 'hi', { isNew: true }))[0], /What book are you reading/);
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /You and Sam are now connected/);
  assert.equal(user('dana').let_in_at, undefined);
  assert.equal(await invitesLeft(db, user('sam')), null);
  assert.doesNotMatch((await say('sam', 'invite')).join(), /invites? left/);
  assert.doesNotMatch(facts(), /invite-only/);
});

test('without an invite Dewey only says they are on the waitlist, and keeps no words', async () => {
  const { say, kept } = world();
  assert.match((await say('dana', 'who has Dune?', { isNew: true }))[0], /^Hi Dana, I'm Dewey[^]*on the waitlist[^]*invite link/);
  assert.match((await say('dana', 'Join ZZZZZZ99'))[0], /doesn't work anymore[^]*on the waitlist/);
  kept.length = 0;
  assert.match((await say('dana', 'books'))[0], /^You're still on the waitlist.* Already have an account on the website\? Connect this number to it: shelf\.is\/connect-whatsapp\?again=1$/);
  assert.deepEqual(await say('dana', 'thanks'), ['❤️']);
  assert.match((await say('dana', 'Join SAMSAM22', { images: [{}] }))[0], /still on the waitlist/); // no photo is read
  assert.match((await say('dana', 'יש למישהו ספר?'))[0], /רשימת ההמתנה/);
  assert.ok(kept.every((e) => e.kind === 'waitlist' && !e.text));
});

test("a friend's link lets a new person in and uses one invite", async () => {
  const { db, say, user } = world();
  await say('dana', 'hi', { isNew: true });
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /You and Sam are now connected/);
  assert.equal(waiting(user('dana')), false);
  assert.equal(await invitesLeft(db, user('sam')), INVITES - 1);
  assert.match((await say('sam', 'invite'))[0], /You have 9 invites left/);
  assert.doesNotMatch((await say('dana', 'books'))[0], /waitlist/);
  await say('dana', 'Join SAMSAM22'); // again
  assert.equal(await invitesLeft(db, user('sam')), INVITES - 1);
});

test('no invites left: members still connect, new people wait, and a refill opens it again', async () => {
  const { db, say, user, useUp } = world();
  useUp('sam');
  assert.match((await say('sam', 'invite'))[0], /used all your invites/);
  assert.match((await say('dana', 'Join SAMSAM22', { isNew: true }))[0], /Sam's invites have run out/);
  assert.equal(waiting(user('dana')), true);
  assert.equal(user('dana').invited_code, 'SAMSAM22');
  assert.equal(db.Connection.rows.length, 0);
  assert.match((await say('boss', 'Join SAMSAM22'))[0], /now connected/);

  assert.equal(await refill(db, user('sam'), INVITES), true);
  assert.equal(await invitesLeft(db, user('sam')), INVITES);
  assert.equal(await refill(db, user('sam'), INVITES), false); // never more than the full number
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /now connected/);
  assert.equal(await invitesLeft(db, user('sam')), INVITES - 1);
});

test('admins have no limit, and someone still waiting lets nobody in', async () => {
  const { db, say, user, useUp } = world();
  useUp('boss', 50);
  assert.equal(await invitesLeft(db, user('boss')), null);
  assert.match((await say('dana', 'Join NANANA22'))[0], /run out/);
  assert.match((await say('dana', 'Join BSSBSS22'))[0], /now connected/);
});

test("a group lets people in without using anyone's invites", async () => {
  const { db, say, user } = world();
  assert.match((await say('dana', 'Join GRPGRP33', { isNew: true }))[0], /You're in Club/);
  assert.equal(waiting(user('dana')), false);
  // On the website too, when an admin approves them.
  await upsertActiveMember({ asServiceRole: { entities: db } }, { group: { id: 'g', name: 'Club' }, email: 'Noa@x.com', joinMethod: 'link' });
  assert.equal(waiting(user('noa')), false);
  assert.equal(await invitesLeft(db, user('sam')), INVITES);
});

test('an invitation by email lets that address in', async () => {
  const { db, user } = world();
  assert.equal(await letInByEmail(db, user('noa')), false);
  db.Connection.rows.push({ id: 'c0', requester_email: 'sam@x.com', recipient_email: 'noa@x.com', status: 'declined' }, { id: 'c1', requester_email: 'sam@x.com', recipient_email: 'xnoa@x.com', status: 'pending' });
  assert.equal(await letInByEmail(db, user('noa')), false);
  db.Connection.rows.push({ id: 'c2', requester_email: 'sam@x.com', recipient_email: 'Noa@X.com', status: 'pending' });
  assert.equal(await letInByEmail(db, user('noa')), true);
  assert.equal(await invitesLeft(db, user('sam')), INVITES - 1);
});

test('joining a WhatsApp shelf into a web account keeps the place and the count', async () => {
  const { db, say, user, useUp } = world();
  await say('dana', 'Join SAMSAM22');
  useUp('dana', 2);
  await carryOver(db, { ...user('dana') }, 'noa');
  assert.equal(waiting(user('noa')), false);
  assert.equal(user('noa').let_in_by, 'sam');
  assert.equal(await invitesLeft(db, user('noa')), INVITES - 2);
});

test('the website: someone waiting counts as signed out, with their own error', async () => {
  const call = (name, body = {}) => POST(new Request(`https://shelf.test/api/fn/${name}`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: JSON.stringify(body),
  }));
  account = { id: 'noa', email: 'noa@x.com', role: 'user', created_date: NEW, extra: {} };
  const blocked = await call('getInviteLink');
  assert.equal(blocked.status, 403);
  assert.match((await blocked.json()).error, /waitlist/);
  assert.equal((await call('manageInvites', { action: 'refill' })).status, 403);
  assert.deepEqual(await (await call('checkInvite')).json(), { in: false });
  assert.equal((await call('getWhatsAppLink')).status, 200);
  delete process.env.INVITE_ONLY_SINCE;
  assert.equal((await call('getMyConnections')).status, 200);
  account = { ...account, role: 'admin' };
  assert.equal((await call('manageInvites', { action: 'refill' })).status, 409);
});

test('the admin page lists the waitlist apart from the people', () => {
  const empty = Object.fromEntries(['books', 'libraries', 'history', 'connections', 'requests', 'groups', 'memberships', 'joinRequests', 'events', 'reading', 'links', 'subscriptions'].map((k) => [k, []]));
  const { db } = world();
  db.User.rows.find((u) => u.id === 'dana').invited_code = 'SAMSAM22';
  const tables = { ...empty, users: db.User.rows, events: [{ user_email: 'wa-1@phone.shelf.is', kind: 'waitlist', created_date: NEW }] };
  const on = adminStats(tables, { now: new Date('2026-12-12T00:00:00Z') });
  assert.deepEqual(on.waitlist.map((p) => [p.name, p.email, p.invited_by]), [['Dana', '', 'Sam'], ['Noa', 'noa@x.com', '']]);
  assert.deepEqual(on.people.map((p) => [p.name, p.invites]), [['Sam', INVITES], ['Boss', null]]);
  assert.deepEqual([on.totals.people, on.attention.waitlist.length, on.period.active.now], [2, 2, 0]);
  delete process.env.INVITE_ONLY_SINCE;
  const off = adminStats(tables, {});
  assert.equal(off.waitlist, null);
  assert.equal(off.people.length, 4);
});
