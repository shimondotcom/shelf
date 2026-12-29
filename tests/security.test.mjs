// What strangers must not be able to do through /api/fn.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY ||= 'test';

// A stand-in for Supabase that understands `column=eq.value` and `column=in.(a,b)`; the bearer token names the caller.
let tables, emails, writes;
beforeEach(() => {
  emails = [];
  writes = [];
  const user = (name) => ({ id: name, email: `${name}@example.com`, full_name: name, username: name, role: 'user', extra: {} });
  tables = {
    users: [user('owner'), user('borrower'), user('stranger')],
    libraries: [{ id: 'lib', name: 'Home', slug: 'home', owner_email: 'owner@example.com', owner_name: 'Owner', owner_username: 'owner', address: '12 Main St, Brooklyn, NY, USA', lat: 40.1, lng: -73.9, extra: {} }],
    books: [
      { id: 'out', title: 'Out', status: 'checked_out', library_id: 'lib', owner_email: 'owner@example.com', borrower_email: 'borrower@example.com', borrower_name: 'Bo Rower', due_date: '2026-12-30', extra: {} },
      { id: 'in', title: 'In', status: 'available', library_id: 'lib', owner_email: 'owner@example.com', extra: {} },
      { id: 'mine', title: 'Private', status: 'personal', library_id: 'lib', owner_email: 'owner@example.com', extra: {} },
    ],
    lending_history: [{ id: 'loan', book_id: 'out', borrower_email: 'borrower@example.com', borrower_name: 'Bo Rower', extra: {} }],
    group_invitations: [{ id: 'inv', group_id: 'g', token: 'secret', status: 'pending', extra: {} }],
    lending_groups: [{ id: 'g', name: 'Private group', join_token: 'j', extra: {} }],
  };
});
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input.url || input));
  const method = init.method || 'GET';
  if (url.hostname === 'api.resend.com') { emails.push(JSON.parse(init.body)); return reply({ id: 'x' }); }
  if (url.pathname.startsWith('/auth/v1/user')) {
    const token = new Headers(init.headers).get('authorization').replace('Bearer ', '');
    return reply({ id: token, email: `${token}@example.com` });
  }
  const table = url.pathname.split('/').pop();
  const one = new Headers(init.headers).get('accept')?.includes('object');
  let rows = tables[table] || [];
  if (method === 'POST') {
    rows = [JSON.parse(init.body)].flat().map((r, i) => ({ id: `new${i}`, ...r }));
    writes.push({ table, method, rows });
  } else {
    for (const [k, v] of url.searchParams) {
      if (v.startsWith('eq.')) rows = rows.filter((r) => String(r[k]) === v.slice(3));
      const any = v.match(/^in\.\((.*)\)$/)?.[1].split(',').map((x) => x.replace(/^"|"$/g, ''));
      if (any) rows = rows.filter((r) => any.includes(String(r[k])));
    }
    if (method === 'PATCH') { writes.push({ table, method, rows: [JSON.parse(init.body)] }); rows = rows.map((r) => ({ ...r, ...JSON.parse(init.body) })); }
  }
  return one ? (rows[0] ? reply(rows[0]) : reply({ code: 'PGRST116', message: 'none' }, 406)) : reply(rows);
};

const { POST } = await import('../api/fn/[name].js');
const { encodeEmailToken } = await import('../server/shared/emailUnsubscribe.js');
const call = async (name, token, body = {}) => {
  const res = await POST(new Request(`https://shelf.test/api/fn/${name}`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body),
  }));
  return { status: res.status, data: await res.json() };
};
const written = (table) => writes.filter((w) => w.table === table).flatMap((w) => w.rows);

test('emails with a caller-supplied body or link cannot be sent from a browser', async () => {
  for (const name of ['sendShelfInviteEmail', '_sendEmail', 'borrowBook', 'constructor']) {
    assert.equal((await call(name, 'stranger', { to: 'x@example.com', sender_name: 'Bank', subject: 'Hi' })).status, 404, name);
  }
  assert.equal(emails.length, 0);
});

test('a shelf page shows no email, street, coordinates or borrower', async () => {
  const { status, data } = await call('getPublicShelf', null, { username: 'owner' });
  assert.equal(status, 200);
  assert.deepEqual(data.books.map((b) => b.id), ['out', 'in']);
  assert.doesNotMatch(JSON.stringify(data), /@example|Main St|NY|40\.1|Rower/);
});

test('a book page needs sign-in, and hides private books and details', async () => {
  assert.equal((await call('getBook', null, { book_id: 'out' })).status, 401);
  const { data } = await call('getBook', 'stranger', { book_id: 'out' });
  assert.equal(data.book.title, 'Out');
  assert.doesNotMatch(JSON.stringify(data), /@example|Main St|Rower/);
  assert.equal((await call('getBook', 'stranger', { book_id: 'mine' })).data.book, null);
});

test('query operators in a request are refused', async () => {
  assert.equal((await call('joinLendingGroup', 'stranger', { action: 'accept_invite', token: { $ne: null } })).status, 400);
  assert.equal((await call('joinLendingGroup', 'stranger', { list: [{ a: { $in: [] } }] })).status, 400);
  assert.equal(writes.length, 0);
});

test('people ask to borrow only as themselves', async () => {
  await call('requestBook', 'stranger', { book_id: 'in', borrower_email: 'borrower@example.com' });
  assert.equal(written('lending_requests')[0].requester_email, 'stranger@example.com');
});

test('only the borrower asks for more time, and the lender\'s token is not readable', async () => {
  const ask = { action: 'request', book_id: 'out', library_id: 'other', requested_due_date: '2027-01-10' };
  assert.equal((await call('handleExtensionRequest', 'stranger', ask)).status, 403);
  assert.equal(writes.length, 0);
  assert.equal((await call('handleExtensionRequest', 'borrower', ask)).status, 200);
  const [row] = written('extension_requests');
  assert.equal(row.library_id, 'lib');
  assert.equal(row.owner_email, 'owner@example.com');
  const token = emails[0].html.match(/approve\?t=([\w-]+)/)[1];
  assert.notEqual(row.approval_token, token);

  tables.extension_requests = [{ ...row, id: 'ext', extra: {} }];
  const answer = (t) => call('handleExtensionRequest', null, { action: 'reject', extensionRequestId: 'ext', token: t });
  assert.equal((await answer(row.approval_token)).status, 401);
  assert.equal((await answer(token)).data.status, 'rejected');
});

test('loan notifications come from the owner, about a real loan', async () => {
  const body = { event: 'returned', book_id: 'out', book_title: 'Click here', borrower_email: 'borrower@example.com', owner_name: 'Bank' };
  assert.equal((await call('notifyLoanEvent', 'stranger', body)).status, 403);
  assert.equal((await call('notifyLoanEvent', 'owner', { ...body, borrower_email: 'stranger@example.com' })).status, 404);
  assert.equal(writes.length, 0);
  assert.equal((await call('notifyLoanEvent', 'owner', body)).data.created, 2);
  assert.doesNotMatch(JSON.stringify(written('notifications')), /Click here|Bank/);
});

test('map lookups need sign-in', async () => {
  assert.equal((await call('setArea', null, { place: 'x' })).status, 401);
  assert.equal((await call('placesAutocomplete', null, { input: 'x' })).status, 401);
});

test('an unsigned unsubscribe link only turns marketing emails off', async () => {
  tables.connections = [{ id: 'c', recipient_email: 'borrower@example.com', status: 'accepted', extra: {} }];
  const body = { marketing_unsubscribed: false, all_unsubscribed: true, remove_connections: true };
  await call('manageUnsubscribe', null, { ...body, token: btoa('borrower@example.com') });
  assert.equal(written('connections').length, 0);
  const [pref] = written('email_preferences');
  assert.equal(pref.marketing_unsubscribed, true);
  assert.equal(pref.all_unsubscribed, false);

  writes = [];
  await call('manageUnsubscribe', null, { ...body, token: decodeURIComponent(encodeEmailToken('Borrower@example.com')) });
  assert.equal(written('email_preferences')[0].all_unsubscribed, true);
});

test('only admins get the numbers on the admin page', async () => {
  assert.equal((await call('getAdminStats')).status, 401);
  assert.equal((await call('activateSticker')).status, 401);
  assert.equal((await call('activateSticker', 'stranger')).status, 403);
  assert.equal((await call('getAdminStats', 'stranger')).status, 403);
  assert.equal((await call('syncWhatsAppTemplates')).status, 401);
  assert.equal((await call('syncWhatsAppTemplates', 'stranger')).status, 403);
  tables.users[0].role = 'admin';
  const { status, data } = await call('getAdminStats', 'owner', { days: 7, zone: 'Not/AZone' });
  assert.equal(status, 200);
  assert.equal(data.totals.people, 3);
});

test('only admins clear things on the admin page, and only from their own list', async () => {
  const body = { keys: ['request:r1'] };
  assert.equal((await call('clearAttention', null, body)).status, 401);
  assert.equal((await call('clearAttention', 'stranger', body)).status, 403);
  tables.users[0].role = 'admin';
  assert.equal((await call('clearAttention', 'owner', { keys: [{}] })).status, 400);
  assert.equal((await call('clearAttention', 'owner', body)).status, 200);
  assert.deepEqual(writes.map((w) => w.table), ['users']);
  assert.deepEqual(writes[0].rows[0].extra.admin_cleared, ['request:r1']);
});

test("Dewey tells people only about their own groups and friends", async () => {
  const { taskDeps } = await import('../server/agent/taskDeps.js');
  const { setRegistry } = await import('../server/client.js');
  const { handlers } = await import('../server/registry.js');
  setRegistry(handlers);
  const deps = taskDeps({ User: { filter: async () => [{ email: 'Stranger@example.com', full_name: 'Stan Ger' }] } });
  const at = (name) => ({ email: `${name}@example.com` });
  tables.group_memberships = [
    { id: 'm1', group_id: 'g', group_name: 'Private group', user_email: 'owner@example.com', user_name: 'Owner', role: 'admin', status: 'active', extra: {} },
    { id: 'm2', group_id: 'g', group_name: 'Private group', user_email: 'borrower@example.com', user_name: 'nameless@example.com', role: 'member', status: 'active', extra: {} },
  ];
  tables.group_invitations = [];
  tables.connections = [{ id: 'c', requester_email: 'owner@example.com', requester_name: 'Owner', recipient_email: 'borrower@example.com', recipient_name: 'Bo Rower', status: 'accepted', extra: {} }];

  assert.deepEqual((await deps.myGroups(at('owner'))).groups.map((g) => g.name), ['Private group']);
  assert.deepEqual((await deps.groupMembers(at('owner'), 'g')).map((m) => m.name), ['Owner', '']); // never an address
  assert.deepEqual((await deps.myFriends(at('owner'))).friends, ['Bo Rower']);
  // Added by address: the name comes from their account, and is never the address.
  const added = (name) => ({ id: name, requester_email: 'borrower@example.com', requester_name: 'Bo Rower', recipient_email: `${name}@example.com`, recipient_name: '', status: 'accepted', extra: {} });
  const before = tables.connections;
  tables.connections = [added('stranger'), added('owner')];
  assert.deepEqual((await deps.myFriends(at('borrower'))).friends, ['Stan Ger', '']);
  tables.connections = before;

  // Lending by name: a friend's address may be shown, a group member's never.
  const accountless = { id: 'n', requester_email: 'stranger@example.com', requester_name: 'Stan', recipient_email: 'myron@example.com', recipient_name: '', status: 'accepted', extra: {} };
  tables.connections = [...before, accountless];
  const lister = taskDeps({ User: { filter: async () => [] }, Connection: { list: async () => tables.connections }, GroupMembership: { filter: async (q) => tables.group_memberships.filter((m) => !q.user_email || m.user_email === q.user_email) } });
  assert.deepEqual(await lister.contacts(at('stranger')), [{ id: 'n', name: '', friend: true, joined: false, address: 'myron@example.com' }]);
  tables.connections = [];
  assert.deepEqual(await lister.contacts(at('owner')), []); // the borrower only shares a group and has no name
  tables.connections = before;

  assert.deepEqual(await deps.myGroups(at('stranger')), { groups: [], invited: [] });
  await assert.rejects(deps.groupMembers(at('stranger'), 'g'));
  assert.deepEqual(await deps.myFriends(at('stranger')), { friends: [], asking: [] });
});

test("Dewey tells people only about their own account, and answers only what's theirs", async () => {
  const { accountDeps } = await import('../server/agent/accountDeps.js');
  const { setRegistry, admin } = await import('../server/client.js');
  const { createEntities } = await import('../lib/entities.js');
  const { handlers } = await import('../server/registry.js');
  setRegistry(handlers);
  const base = accountDeps(createEntities(admin));
  const deps = { ...base, openHandovers: async () => [] };
  const at = (name) => ({ id: name, email: `${name}@example.com`, lang: 'en' });
  const now = new Date().toISOString();
  tables.lending_requests = [{ id: 'r', book_id: 'in', book_title: 'In', owner_email: 'owner@example.com', owner_name: 'Owner', requester_email: 'borrower@example.com', requester_name: 'borrower@example.com', status: 'pending', updated_date: now, extra: {} }];
  tables.extension_requests = [{ id: 'e', book_id: 'out', book_title: 'Out', owner_email: 'owner@example.com', borrower_email: 'borrower@example.com', borrower_name: 'Bo Rower', status: 'pending', extra: {} }];
  tables.connections = [{ id: 'c', requester_email: 'borrower@example.com', requester_name: 'Bo Rower', recipient_email: 'owner@example.com', status: 'pending', extra: {} }];
  tables.group_memberships = [
    { id: 'm1', group_id: 'g', user_email: 'owner@example.com', role: 'admin', status: 'active', extra: {} },
    { id: 'm2', group_id: 'g', user_email: 'borrower@example.com', role: 'member', status: 'active', extra: {} },
  ];
  tables.group_join_requests = [{ id: 'j', group_id: 'g', group_name: 'Private group', requester_email: 'x@example.com', requester_name: 'Xan', status: 'pending', extra: {} }];
  tables.group_invitations = [{ id: 'i', group_id: 'h', group_name: 'Other group', invited_email: 'owner@example.com', token: 'secret', status: 'pending', extra: {} }];
  tables.waitlist = [{ id: 'w', book_id: 'out', book_title: 'Out', library_id: 'lib', email: 'borrower@example.com', name: 'borrower@example.com', notified: false, extra: {} }];

  const owner = await deps.waiting(at('owner'));
  assert.deepEqual(owner.map((i) => i.type), ['borrow', 'more', 'friend', 'invited', 'join']);
  assert.equal((await deps.askedFor(at('borrower'))).length, 2);
  assert.deepEqual(await deps.waitlists(at('owner')), { mine: [{ title: 'Out', names: ['A member'] }], on: [] });
  // Never an address or a secret link of someone else.
  assert.doesNotMatch(JSON.stringify([owner, await deps.askedFor(at('borrower')), await deps.waitlists(at('owner'))]), /@|secret/);

  // The book came back, so nobody is waiting for more time with it.
  const out = tables.books.find((b) => b.id === 'out');
  out.status = 'available';
  assert.ok(!(await deps.waiting(at('owner'))).some((i) => i.type === 'more'));
  assert.ok(!(await deps.askedFor(at('borrower'))).some((r) => r.more));
  out.status = 'checked_out';

  // A member who isn't the admin doesn't see who wants to join.
  assert.deepEqual(await deps.waiting(at('borrower')), []);
  assert.deepEqual(await deps.waiting(at('stranger')), []);
  assert.deepEqual(await deps.askedFor(at('stranger')), []);
  assert.deepEqual(await deps.waitlists(at('stranger')), { mine: [], on: [] });
  assert.equal((await deps.settings(at('stranger'))).email, 'stranger@example.com');

  writes = [];
  for (const item of owner.filter((i) => ['friend', 'invited', 'join'].includes(i.type))) {
    await deps.answerWaiting(at('stranger'), item, true).catch(() => {});
  }
  for (const t of ['connections', 'group_invitations', 'group_join_requests', 'group_memberships']) assert.deepEqual(written(t), [], t);
});
