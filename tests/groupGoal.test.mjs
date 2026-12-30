// A new group opens when five friends of whoever started it have joined (functions/shared/groupGoal.ts).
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

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
setRegistry((await import('../server/registry.js')).handlers);
const { createEntities } = await import('../lib/entities.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { groupMessage } = await import('../server/shared/invites.js');
const { loadNews } = await import('../server/shared/newBooks.js');

const NOA = 'noa@example.com'; // starts the group
const FRIENDS = ['Reuben', 'Gavriel', 'Omer', 'Ina', 'Sam', 'Tal'];
const mail = (name) => `${name.toLowerCase()}@example.com`;
const as = async (email, fn, body = {}) => (await invokeFunction(fn, body, { actorEmail: email })).data;
const db = createEntities(admin);
const states = {};
const say = async (email, text) => {
  const user = tables.users.find((u) => u.email === email);
  const deps = { ...inviteDeps(db), loadState: async () => states[email], saveState: async (_u, s) => { states[email] = s; }, shelfUrl: () => 'https://shelf.is/x' };
  return (await handleMessage({ user, text }, deps)).replies.map((r) => r.text || r);
};
const run = async (iso) => {
  at(iso);
  const before = sent.length;
  await invokeFunction('sendGroupJoins', {});
  return sent.slice(before).map((m) => `${m.To.slice(-1)}: ${m.Body}`);
};

let group;
const link = () => tables.lending_groups.find((g) => g.id === group.id).extra?.dewey_code;
beforeEach(async () => {
  at('2026-12-30T10:00:00Z');
  failing = false;
  sent.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  for (const k of Object.keys(states)) delete states[k];
  Object.assign(tables, {
    users: [{ id: 'u1', email: NOA, full_name: 'Noa' }, ...FRIENDS.map((n) => ({ id: n, email: mail(n), full_name: n }))],
    books: [
      { id: 'b1', title: 'Dune', status: 'available', owner_email: NOA },
      { id: 'b2', title: 'Emma', status: 'available', owner_email: mail('Reuben') },
    ],
    whatsapp_links: [{ id: 'l1', user_id: 'u1', phone: '+972540000001' }, { id: 'l2', user_id: 'Reuben', phone: '+972540000002' }],
    whatsapp_contacts: [[1, NOA], [2, mail('Reuben')]].map(([n, email]) => ({ id: `c${n}`, address: `whatsapp:+97254000000${n}`, sender: 'whatsapp:+12165009420', user_email: email, lang: 'en', last_inbound_at: '2026-12-30T09:00:00Z' })),
    libraries: [{ id: 'home', owner_email: NOA, lat: 32.08, lng: 34.78 }, { id: 'home2', owner_email: mail('Reuben'), lat: 32.08, lng: 34.78 }],
  });
  ({ group } = await as(NOA, 'createLendingGroup', { name: 'Book Club' }));
  tables.lending_groups.find((g) => g.id === group.id).extra.dewey_code = 'GRPGRP33';
});
const join = (name) => say(mail(name), `Join ${link()}`);

test('until five friends are in, members see the books but nobody can borrow', async () => {
  assert.match((await join('Reuben'))[0], /1 of 5 friends are in\. When 4 more join, the group opens and you can all borrow from each other\. I'll tell you when it does\./);
  const page = await as(mail('Reuben'), 'getGroupDetail', { group_id: group.id });
  assert.deepEqual(page.group.goal, { goal: 5, joined: 1, left: 4 });
  assert.deepEqual(page.books.map((b) => b.title).sort(), ['Dune', 'Emma']);
  assert.deepEqual((await as(mail('Reuben'), 'getMyGroups')).groups.map((g) => [g.bookCount, g.goal.joined]), [[2, 1]]);
  assert.deepEqual((await as(mail('Reuben'), 'getFriendBooks')).books, []);
  await assert.rejects(as(mail('Reuben'), 'requestBook', { book_id: 'b1', group_id: group.id }), /isn't open yet/);
  assert.match((await say(mail('Reuben'), 'books'))[0], /^Your group Book Club isn't open yet\. 1 of 5 .*Text "invite to Book Club"/);
  const news = await loadNews(db, [{ recipient_email: mail('Reuben'), payload: { book_id: 'b1' } }]);
  assert.deepEqual(news(mail('Reuben')), []);
});

test('the fifth friend opens it, everyone else hears once, and it stays open', async () => {
  for (const n of FRIENDS.slice(0, 4)) await join(n);
  assert.equal(tables.lending_groups[0].extra.opened_at, undefined);
  assert.match((await join('Sam'))[0], /You made it 5 friends, so the group is open now 🎉/);
  assert.ok(tables.lending_groups[0].extra.opened_at);
  const told = tables.notifications.filter((n) => n.type === 'group_opened').map((n) => n.recipient_email).sort();
  assert.deepEqual(told, [NOA, ...FRIENDS.slice(0, 4).map(mail)].sort());

  const messages = await run('2026-12-30T10:20:00Z');
  assert.equal(messages.length, 2, messages.join('\n'));
  assert.match(messages[0], /^1: 🎉 Book Club is open! 5 friends are in, .* There's 1 book you can borrow\. Text "books" to see it\.$/);
  assert.deepEqual(await run('2026-12-30T12:00:00Z'), []);

  assert.equal((await as(mail('Reuben'), 'getGroupDetail', { group_id: group.id })).group.goal, null);
  assert.deepEqual((await as(mail('Reuben'), 'getFriendBooks')).books.map((b) => b.title), ['Dune']);
  const m = tables.group_memberships.find((x) => x.user_email === mail('Omer'));
  await as(mail('Omer'), 'updateGroupMember', { membership_id: m.id, action: 'leave' });
  assert.equal((await as(mail('Reuben'), 'getGroupDetail', { group_id: group.id })).group.goal, null);
  await join('Tal');
  assert.equal(tables.notifications.filter((n) => n.type === 'group_opened').length, 5);
});

test('leaving and coming back does not count twice', async () => {
  for (const n of FRIENDS.slice(0, 4)) await join(n);
  await say(mail('Ina'), 'undo');
  assert.match((await join('Ina'))[0], /4 of 5 friends are in\. When 1 more joins/);
  assert.equal(tables.lending_groups[0].extra.opened_at, undefined);
});

test('nobody is told on Shabbat or at night', async () => {
  at('2027-01-01T15:30:00Z'); // Friday evening in Israel
  for (const n of FRIENDS.slice(0, 5)) await join(n);
  assert.deepEqual(await run('2027-01-01T16:00:00Z'), []);
  assert.deepEqual(await run('2027-01-02T10:00:00Z'), []);
  assert.deepEqual(await run('2027-01-02T23:00:00Z'), []);
  // By then more than a day has passed since they wrote, and the template isn't approved here.
  tables.whatsapp_contacts.forEach((c) => { c.last_inbound_at = '2027-01-03T07:00:00Z'; });
  assert.equal((await run('2027-01-03T08:00:00Z')).length, 2);
});

test('groups from before are open', async () => {
  tables.lending_groups[0].extra = { dewey_code: 'GRPGRP33' };
  await join('Reuben');
  assert.equal((await as(mail('Reuben'), 'getGroupDetail', { group_id: group.id })).group.goal, null);
  const seen = async () => (await as(mail('Reuben'), 'getFriendBooks')).books.map((b) => [b.title, b.source, b.groups.map((g) => g.name)]);
  assert.deepEqual(await seen(), [['Dune', 'group', ['Book Club']]]);
  // A friend's book is still in the group they share.
  tables.books[0].library_id = 'home';
  tables.connections.push({ id: 'c-friends', requester_email: NOA, recipient_email: mail('Reuben'), status: 'accepted', extra: {} });
  assert.deepEqual(await seen(), [['Dune', 'friend', ['Book Club']]]);
});

test('Dewey says how it works before he starts a group', async () => {
  const count = () => tables.lending_groups.length;
  const first = await say(mail('Tal'), 'start a group for Page Turners');
  assert.match(first[0], /^Page Turners opens when 5 friends have joined\..* Shall I start it\?$/);
  assert.equal(count(), 1);
  assert.match((await say(mail('Tal'), 'no'))[0], /no new group/);
  await say(mail('Tal'), 'start a group for Page Turners');
  await say(mail('Tal'), 'friends');
  await say(mail('Tal'), 'yes'); // too late: they turned to something else
  assert.equal(count(), 1);
  await say(mail('Tal'), 'start a group for Page Turners');
  const [ready, forward] = await say(mail('Tal'), 'yes');
  assert.equal(count(), 2);
  assert.match(ready, /^✓ Page Turners is ready\./);
  assert.match(forward, /Help us open "Page Turners" on Shelf! Once 5 friends join/);

  assert.match((await say(mail('Ina'), 'start a group'))[0], /called\? It opens when 5 friends/);
  assert.match((await say(mail('Ina'), 'Night Owls'))[0], /^✓ Night Owls is ready/);
});

test('the message to forward says it in every language', () => {
  for (const lang of ['en', 'he', 'ar', 'es', 'fr', 'de', 'hi', 'pt', 'zh']) {
    const text = groupMessage('AB12CD34', 'Page Turners', lang, 5);
    assert.match(text, /5/); assert.match(text, /Page Turners/); assert.doesNotMatch(text, /\{/);
    assert.doesNotMatch(groupMessage('AB12CD34', 'Page Turners', lang).split('\n')[0], /5/);
  }
});
