// Asking for more time with a book, and the records behind Dewey's tasks, against a
// stand-in for the database.
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
delete process.env.TWILIO_ACCOUNT_SID;

const tables = {};
const emails = [];
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String(row[k] ?? '');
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
  if (init.method === 'POST') { const made = [body].flat().map((r, i) => ({ id: `n${rows.length + i}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[url.pathname.split('/').pop()] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handlers } = await import('../server/registry.js');
const { taskDeps } = await import('../server/agent/taskDeps.js');
setRegistry(handlers);
const deps = taskDeps(createEntities(admin));

const seed = () => {
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'owner@example.com', full_name: 'Noa' }, { id: 'u2', email: 'dana@example.com', full_name: 'Dana' }, { id: 'u3', email: 'eve@example.com', full_name: 'Eve' }],
    books: [
      { id: 'b1', title: 'Dune', status: 'checked_out', owner_email: 'owner@example.com', owner_name: 'Noa', borrower_email: 'dana@example.com', borrower_name: 'Dana', due_date: '2027-01-10', library_id: 'l1' },
      { id: 'b2', title: 'Emma', status: 'available', owner_email: 'owner@example.com', library_id: 'l1' },
    ],
    libraries: [{ id: 'l1', owner_email: 'owner@example.com', owner_name: 'Noa' }],
    extension_requests: [], lending_history: [{ id: 'h1', book_id: 'b1', status: 'out', due_date: '2027-01-10' }],
    connections: [{ id: 'c1', status: 'accepted', requester_email: 'owner@example.com', recipient_email: 'wa-1@phone.shelf.is', recipient_name: 'Tal' }],
    group_memberships: [], waitlist: [], notifications: [],
  });
  emails.length = 0;
};
const [owner, dana, eve] = ['owner@example.com', 'dana@example.com', 'eve@example.com'].map((email) => ({ email }));

test('only the person who has the book can ask for more time', async () => {
  seed();
  await assert.rejects(deps.doTask(eve, 'ask_time', { book: { id: 'b1' }, date: '2027-01-20' }), { status: 403 });
  assert.equal(emails.length, 0);
  await deps.doTask(dana, 'ask_time', { book: { id: 'b1' }, date: '2027-01-20' });
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, 'owner@example.com');
  assert.match(emails[0].subject, /Dana.*Dune/);
  const [request] = tables.extension_requests;
  assert.equal(request.status, 'pending');

  await assert.rejects(invokeFunction('handleExtensionRequest', { action: 'approve', extensionRequestId: request.id }, { actorEmail: eve.email }), { status: 403 });
  await invokeFunction('handleExtensionRequest', { action: 'approve', extensionRequestId: request.id }, { actorEmail: owner.email });
  assert.equal(tables.books[0].due_date, '2027-01-20');
  assert.equal(tables.lending_history[0].due_date, '2027-01-20');
});

test('giving more time also answers a waiting request', async () => {
  seed();
  await deps.doTask(dana, 'ask_time', { book: { id: 'b1' }, date: '2027-01-20' });
  await assert.rejects(deps.doTask(eve, 'give_time', { book: { id: 'b1' }, date: '2027-02-01' }), { status: 403 });
  await deps.doTask(owner, 'give_time', { book: { id: 'b1' }, date: '2027-02-01' });
  assert.equal(tables.books[0].due_date, '2027-02-01');
  assert.equal(tables.extension_requests[0].status, 'approved');
});

test('people can only change their own books, and not while they are lent out', async () => {
  seed();
  for (const kind of ['remove', 'hide', 'show']) await assert.rejects(deps.doTask(eve, kind, { book: { id: 'b2' } }), { status: 403 });
  await assert.rejects(deps.doTask(owner, 'remove', { book: { id: 'b1' } }), { status: 409 });
  await deps.doTask(owner, 'hide', { book: { id: 'b2' } });
  assert.equal(tables.books[1].status, 'personal');
  await deps.doTask(owner, 'remove', { book: { id: 'b2' } });
  assert.deepEqual(tables.books.map((b) => b.id), ['b1']);
});

test('removing a book someone asked for tells them no, but only if its owner knew', async () => {
  seed();
  const ask = (id, email, more = {}) => ({ id, book_id: 'b2', book_title: 'Emma', owner_email: owner.email, requester_email: email, requester_name: 'Dana', status: 'pending', created_date: '2026-12-20', ...more });
  // Approved long ago, lent and back again: nobody waits any more.
  tables.lending_requests = [ask('r1', dana.email), ask('r0', eve.email, { status: 'approved', created_date: '2026-06-01' })];
  tables.lending_history.push({ id: 'h2', book_id: 'b2', borrower_email: eve.email, status: 'returned', created_date: '2026-06-03' });
  assert.deepEqual(await deps.waitingFor(owner, ['b2']), [{ id: 'r1', book_id: 'b2', title: 'Emma', name: 'Dana' }]);
  assert.deepEqual(await deps.waitingFor(eve, ['b2']), []);
  await assert.rejects(deps.doTask(owner, 'remove', { book: { id: 'b2' } }), { status: 409 });
  await assert.rejects(deps.doTask(eve, 'remove', { book: { id: 'b2', requests: ['r1'] } }), { status: 403 });
  assert.equal(tables.lending_requests[0].status, 'pending');
  await deps.doTask(owner, 'remove', { book: { id: 'b2', requests: ['r1'] } });
  assert.deepEqual(tables.lending_requests.map((r) => r.status), ['rejected', 'approved']);
  assert.deepEqual(tables.notifications.map((n) => n.recipient_email), [dana.email]);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to[0] || emails[0].to, dana.email);
  assert.deepEqual(tables.books.map((b) => b.id), ['b1']);
});

test('a reminder reaches the borrower', async () => {
  seed();
  assert.deepEqual(await deps.doTask(owner, 'remind', { book: { id: 'b1' } }), { sent: true });
  assert.equal(emails[0].to, 'dana@example.com');
  tables.books[0].borrower_email = 'wa-1@phone.shelf.is';
  assert.deepEqual(await deps.doTask(owner, 'remind', { book: { id: 'b1' } }), { sent: false });
});

test("the people to choose from never come with a WhatsApp-only address", async () => {
  seed();
  assert.deepEqual(await deps.contacts(owner), [{ id: 'c1', name: 'Tal', friend: true, joined: true, address: '' }]);
  await deps.doTask(owner, 'lend', { book: { id: 'b2' }, to: { id: 'c1', name: 'Tal' }, date: '2027-02-01' });
  assert.equal(tables.books[1].borrower_email, 'wa-1@phone.shelf.is');
  assert.equal(tables.books[1].due_date, '2027-02-01');
});

test('saying yes or no to Dewey answers the request itself, once', async () => {
  seed();
  await deps.doTask(dana, 'ask_time', { book: { id: 'b1' }, date: '2027-01-20' });
  const [r] = await deps.openExtensions(owner);
  assert.deepEqual([r.book_id, r.name, r.due], ['b1', 'Dana', '2027-01-20']);
  const book = { id: r.book_id, extension_id: r.id };
  await assert.rejects(deps.doTask(eve, 'approve', { book }), { status: 403 });
  await deps.doTask(owner, 'approve', { book });
  assert.equal(tables.books[0].due_date, '2027-01-20');
  await assert.rejects(deps.doTask(owner, 'decline', { book }), { status: 409 });
});

test('the email says what to text Dewey only when WhatsApp is connected', async () => {
  seed();
  const { textDewey } = await import('../server/shared/requestAnswers.js');
  const { emailKit } = await import('../server/shared/emailLanguage.js');
  const api = { asServiceRole: { entities: createEntities(admin) } };
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'x' });
  try {
    const line = (name, lang = 'en') => textDewey(api, owner.email, emailKit(lang).t, name);
    assert.equal(await line('Dana Levi'), '');
    tables.whatsapp_links = [{ id: 'w1', user_id: 'u1', phone: '+1555' }];
    assert.match(await line('Dana Levi'), /text=Tell%20Dana%20yes"[^>]*>Tell Dana yes<\/a>" or "<a/);
    assert.match(await line('Sam', 'he'), new RegExp(encodeURIComponent('לענות ל-Sam כן')));
    assert.equal(await line('dana@example.com'), '');
  } finally {
    delete process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_AUTH_TOKEN; delete tables.whatsapp_links;
  }
});

test('deleting a book on the website shows who waits, and tells them only once its owner has seen it', async () => {
  seed();
  const ask = (id, who, name) => ({ id, book_id: 'b2', book_title: 'Emma', owner_email: owner.email, requester_email: who.email, requester_name: name, status: 'pending', created_date: '2026-12-20' });
  tables.lending_requests = [ask('r1', dana, 'Dana')];
  const as = async (who, body) => (await invokeFunction('deleteBook', { book_id: 'b2', ...body }, { actorEmail: who.email })).data;
  await assert.rejects(as(eve, { check: true }), { status: 403 });
  await assert.rejects(as(eve, { requests: ['r1'] }), { status: 403 });
  assert.deepEqual(await as(owner, { check: true }), { deleted: false, waiting: [{ id: 'r1', name: 'Dana' }] });
  tables.lending_requests.push(ask('r2', eve, 'Eve'));
  assert.equal((await as(owner, { requests: ['r1'] })).waiting.length, 2);
  assert.equal(tables.notifications.length, 0);
  assert.deepEqual(await as(owner, { requests: ['r1', 'r2'] }), { deleted: true });
  assert.deepEqual(tables.notifications.map((n) => n.recipient_email), [dana.email, eve.email]);
  assert.deepEqual(tables.books.map((b) => b.id), ['b1']);
  // A book nobody asked for just goes.
  seed();
  tables.lending_requests = [];
  assert.deepEqual(await as(owner, {}), { deleted: true });
});
