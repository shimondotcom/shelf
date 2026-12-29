// The "This book belongs to:" stickers, through the functions themselves on a pretend database.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
for (const k of ['TWILIO_ACCOUNT_SID', 'DEPOSITS_ENABLED', 'INVITE_ONLY_SINCE']) delete process.env[k];

let tables = {};
let ids = 0;
let mails = [];
const matches = (row, params) => [...params].every(([k, v]) => {
  // or=(a.eq."x",b.eq."x"), as the lookup of a shared shelf asks
  if (k === 'or') return [...v.matchAll(/(\w+)\.eq\."?([^",()]+)"?/g)].some(([, col, value]) => row[col] === value);
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String((k.startsWith('extra->>') ? row.extra?.[k.slice(8)] : row[k]) ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('is.')) return have === v.slice(3).replace('null', '');
  if (v.startsWith('ilike.')) return have.toLowerCase().includes(v.slice(6).replaceAll('*', '').toLowerCase());
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') mails.push(JSON.parse(init.body));
  if (!url.pathname.startsWith('/rest/')) return json({});
  const body = init.body ? JSON.parse(init.body) : null;
  const name = url.pathname.split('/').pop();
  const rows = (tables[name] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
setRegistry(handlers);


const { createEntities } = await import('../lib/entities.js');
const { admin } = await import('../server/client.js');
const { forgetOldFinds, MAX_FINDS } = await import('../server/shared/homeStickers.js');

const [NOA, DANA, ZOE] = ['noa', 'dana', 'zoe'].map((n) => `${n}@example.com`);
const CODE = '7K3M9QX';
beforeEach(() => {
  mails = [];
  const now = new Date().toISOString();
  const row = (r) => ({ created_date: now, updated_date: now, extra: {}, ...r });
  const person = (id, email, full_name) => row({ id, email, full_name, role: 'user' });
  tables = {
    users: [person('noa', NOA, 'Noa Levi'), person('dana', DANA, 'Dana Cohen'), person('zoe', ZOE, 'Zoe')],
    libraries: [row({ id: 'l1', name: 'Home', owner_email: NOA, owner_name: 'Noa Levi' })],
    books: [row({ id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'available', library_id: 'l1', owner_email: NOA })],
    book_stickers: [row({ id: 's1', code: CODE, kind: 'home', book_id: 'b1', scans: 0 })],
    sticker_finds: [], lending_requests: [], lending_history: [], notifications: [], connections: [],
  };
});
const go = async (actorEmail, action, rest = {}) => (await invokeFunction('homeSticker', { code: CODE, action, ...rest }, { actorEmail })).data;
const status = (e) => e.status;

test('someone without an account sees the title and a first name, nothing else', async () => {
  const { sticker } = await go('', 'open');
  assert.deepEqual(sticker, { code: CODE, home: true, name: 'Noa', role: 'visitor', book: { title: 'Dune', author: 'Frank Herbert', cover_image: '' }, can_borrow: true, asked: false, wanted: false });
  tables.books[0].extra = { only_me: true };
  assert.equal((await go('', 'open')).sticker.book, null);
});

test('a book in hand is lent with one yes, and that makes nobody friends', async () => {
  assert.equal((await go(DANA, 'borrow', { due_date: '2027-02-01' })).sticker.asked, true);
  const [request] = tables.lending_requests;
  assert.deepEqual([request.status, request.extra.in_hand, tables.books[0].status], ['pending', true, 'available']);
  const { data } = await invokeFunction('respondLendingRequest', { request_id: request.id, action: 'approve' }, { actorEmail: NOA });
  assert.equal(data.status, 'lent');
  assert.deepEqual([tables.books[0].status, tables.books[0].borrower_email, tables.lending_requests[0].status], ['checked_out', DANA, 'lent']);
  assert.equal(tables.connections.length, 0);
  assert.equal(tables.notifications.some((n) => n.type === 'borrow_approved'), false);

  // Everyone else only sees that they can't borrow it.
  const seen = (await go(ZOE, 'open')).sticker;
  assert.equal(seen.can_borrow, false);
  assert.ok(!JSON.stringify(seen).includes('Dana'));
  assert.equal((await go(DANA, 'open')).sticker.role, 'borrower');
  assert.equal((await go(NOA, 'open')).sticker.borrower, 'Dana Cohen');
});

test('an ordinary request still waits for the handover', async () => {
  await invokeFunction('requestBook', { book_id: 'b1', sticker_code: '7K3M9QZ' }, { actorEmail: DANA });
  const { data } = await invokeFunction('respondLendingRequest', { request_id: tables.lending_requests[0].id, action: 'approve' }, { actorEmail: NOA });
  assert.equal(data.status, 'approved');
  assert.equal(tables.books[0].status, 'available');
  // Then they meet, and Dana scans it.
  await go(DANA, 'borrow');
  assert.equal(tables.books[0].status, 'checked_out');
});

test('an old yes cannot lend the book again', async () => {
  tables.lending_requests.push({ id: 'old', book_id: 'b1', requester_email: DANA, owner_email: NOA, status: 'approved', created_date: '2026-01-01T00:00:00Z', extra: {} });
  tables.lending_history.push({ id: 'h', book_id: 'b1', borrower_email: DANA, status: 'returned_on_time', created_date: '2026-01-02T00:00:00Z', extra: {} });
  await go(DANA, 'borrow');
  assert.equal(tables.books[0].status, 'available');
  assert.equal(tables.lending_requests.at(-1).status, 'pending');
});

test('what a finder writes reaches only the owner, and never the email', async () => {
  const { sticker } = await go('', 'found', { place: 'else', message: 'On the 18 bus', contact: 'me@example.org' });
  assert.ok(!JSON.stringify(sticker).includes('18 bus'));
  assert.deepEqual((await go(NOA, 'open')).sticker.finds.map((f) => [f.message, f.contact]), [['On the 18 bus', 'me@example.org']]);
  assert.equal((await go(DANA, 'open')).sticker.finds, undefined);
  assert.deepEqual(mails.map((m) => m.to), [NOA]);
  assert.ok(!JSON.stringify([mails, tables.notifications]).includes('18 bus'));
  await assert.rejects(go('', 'found', { place: 'else' }), /write a message/);
  for (let i = 1; i < MAX_FINDS; i++) await go('', 'found', { place: 'else', message: 'Hello' });
  await assert.rejects(go('', 'found', { place: 'else', message: 'Hello' }), (e) => status(e) === 429);
});

test('found on a public bookshelf: the owner is asked once, and a yes frees the book', async () => {
  await go('', 'found', { place: 'shelf' });
  await go('', 'found', { place: 'shelf' });
  assert.equal(tables.sticker_finds.length, 1);
  assert.equal(mails.length, 1);
  const find_id = tables.sticker_finds[0].id;
  await assert.rejects(go(DANA, 'answer', { find_id, free: true }), (e) => status(e) === 404);
  assert.equal((await go('', 'open')).sticker.wanted, false);

  assert.equal((await go(NOA, 'answer', { find_id, free: false })).title, 'Dune');
  assert.equal((await go('', 'open')).sticker.wanted, true);

  tables.books[0].status = 'checked_out';
  await assert.rejects(go(NOA, 'answer', { find_id, free: true }), (e) => status(e) === 409);
  tables.books[0].status = 'available';
  assert.deepEqual((await go(NOA, 'answer', { find_id, free: true })).sticker, { code: CODE });
  assert.equal(tables.books.length, 0);
  assert.equal(tables.sticker_finds.length, 0);
  const { sticker } = (await invokeFunction('bookSticker', { code: CODE, action: 'open' })).data;
  assert.equal(sticker.book.title, 'Dune');
  assert.ok(!JSON.stringify(sticker).includes('Noa'));
});

test('giving a book away tells whoever waits for it no, and keeps no photo of the owner', async () => {
  tables.books[0].cover_image = 'https://auth.shelf.is/storage/v1/object/public/covers/agent/noa/1.jpg';
  await invokeFunction('requestBook', { book_id: 'b1' }, { actorEmail: DANA });
  await go(NOA, 'give_away');
  assert.equal(tables.lending_requests[0].status, 'rejected');
  assert.equal(tables.book_stickers[0].cover_image, '');
});

test('only the owner says which book it is, and a book not on their shelf is added', async () => {
  for (const action of ['claim', 'release', 'borrow', 'give_away', 'answer']) await assert.rejects(go('', action), (e) => status(e) === 401);
  await assert.rejects(go(DANA, 'claim', { title: 'Emma' }), (e) => status(e) === 409);
  for (const action of ['release', 'give_away']) await assert.rejects(go(DANA, action), (e) => status(e) === 404);
  assert.equal((await go(NOA, 'release')).sticker.role, 'new');
  assert.equal((await go(NOA, 'claim', { title: 'Dune', author: 'Frank Herbert' })).added, false);
  assert.equal(tables.books.length, 1);
  assert.equal((await go(NOA, 'claim', { title: 'Emma', author: 'Jane Austen' })).added, true);
  assert.equal(tables.book_stickers[0].book_id, tables.books[1].id);
});

test('the page for street books does nothing to somebody\'s own book', async () => {
  for (const action of ['open', 'taken', 'left', 'name']) assert.deepEqual((await invokeFunction('bookSticker', { code: CODE, action, title: 'Mine now', bookcase_id: 'c1' })).data, { sticker: { code: CODE, home: true } });
  assert.equal(tables.sticker_events, undefined);
});

test('finds are forgotten after 30 days', async () => {
  tables.sticker_finds.push(...[29, 31].map((d) => ({ id: `d${d}`, sticker_id: 's1', created_date: new Date(Date.now() - d * 86400000).toISOString(), extra: {} })));
  await forgetOldFinds(createEntities(admin));
  assert.deepEqual(tables.sticker_finds.map((f) => f.id), ['d29']);
});
