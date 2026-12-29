import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // the Deno.env shim the ported code reads
const { activate, findSticker, left, lookUp, MAX_EVENTS, MAX_LOOKUPS, nameBook, plainLine, putIn, stickerPage, taken, undoActivation } = await import('../server/shared/stickers.js');

const OL = { title: 'Dune', authors: [{ name: 'Frank Herbert' }], cover: { large: 'https://covers.openlibrary.org/dune.jpg' }, identifiers: { isbn_13: ['9780441172719'] } };
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes('/api/books')) return Response.json(u.includes('9780441172719') ? { 'ISBN:9780441172719': OL } : {});
  if (u.includes('/search.json')) return Response.json({ docs: [{ title: 'Dune', author_name: ['Frank Herbert'], isbn: ['9780441172719'] }, { title: 'Dune', author_name: ['Frank Herbert'] }] });
  return new Response('', { status: 404 });
};

const { change, readScan, sendWaiting } = await import('../src/lib/stickerQueue.js');

let tables, db;
beforeEach(() => {
  let n = 0;
  tables = {
    BookSticker: [{ id: 's1', code: '7K3M9QX', scans: 0 }],
    StickerEvent: [],
    Bookcase: [{ id: 'c1', name: 'Bialik Square', name_he: 'כיכר ביאליק', city: 'Tel Aviv', lat: 32.07, lng: 34.77, gone: false }, { id: 'c2', name: 'Old one', gone: true }],
  };
  const hit = (r, q) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : r[k] === v));
  db = Object.fromEntries(Object.keys(tables).map((name) => [name, {
    filter: async (q, sort, limit) => { const rows = tables[name].filter((r) => hit(r, q)); return (sort === '-created_date' ? rows.reverse() : rows).slice(0, limit ?? undefined); },
    create: async (d) => { tables[name].push({ id: `e${n++}`, created_date: new Date().toISOString(), ...d }); },
    update: async (id, d) => Object.assign(tables[name].find((r) => r.id === id), d),
    delete: async (id) => { tables[name] = tables[name].filter((r) => r.id !== id); },
  }]));
});
const sticker = () => tables.BookSticker[0];
const earlier = (minutes) => tables.StickerEvent.forEach((e) => { e.created_date = new Date(new Date(e.created_date) - minutes * 60000).toISOString(); });

test('a sticker is found by its code, in small letters too, and nothing else is', async () => {
  assert.equal((await findSticker(db, ' 7k3m9qx ')).id, 's1');
  for (const code of ['7K3M9QY', '', null, { $ne: null }, '7K3M9Q', 's1']) assert.equal(await findSticker(db, code), null);
});

test('a book is named once, then travels', async () => {
  assert.deepEqual(await stickerPage(db, sticker()), { code: '7K3M9QX', book: null, state: 'new', journey: [], stops: 0 });
  await nameBook(db, sticker(), { isbn: '978-0-441-17271-9' });
  await left(db, sticker(), 'c1');
  await taken(db, sticker());
  const page = await stickerPage(db, sticker());
  assert.deepEqual([page.book.title, page.book.author, page.book.isbn], ['Dune', 'Frank Herbert', '9780441172719']);
  assert.equal(page.state, 'taken');
  assert.equal(page.stops, 1);
  assert.deepEqual(page.journey.map((e) => [e.kind, e.place?.name || null]), [['taken', null], ['left', 'Bialik Square']]);
  assert.match(page.journey[0].day, /^\d{4}-\d\d-\d\d$/);
});

test('nothing says who scanned it', async () => {
  await taken(db, sticker());
  assert.equal(tables.StickerEvent[0].created_by, '');
  assert.equal(tables.StickerEvent[0].created_by_id, '');
});

test('a double tap counts once, but the next reader counts again', async () => {
  await taken(db, sticker());
  await taken(db, sticker());
  assert.equal(tables.StickerEvent.length, 1);
  earlier(60);
  await taken(db, sticker());
  assert.equal(tables.StickerEvent.length, 2);
});

test('only a bookcase on the map, that is still there', async () => {
  for (const id of ['c2', 'nope', '', undefined]) await assert.rejects(left(db, sticker(), id), /Choose a bookcase/);
});

test('one sticker takes only so much in a day', async () => {
  for (let i = 0; i < MAX_EVENTS; i++) { await taken(db, sticker()); earlier(11); }
  await assert.rejects(taken(db, sticker()), (e) => e.status === 429);
  earlier(24 * 60);
  await taken(db, sticker());
  sticker().lookups = { day: new Date().toISOString().slice(0, 10), n: MAX_LOOKUPS };
  await assert.rejects(lookUp(db, sticker(), { title: 'Dune' }), (e) => e.status === 429);
});

test('a typed title is plain text without links, and never brings a picture', async () => {
  assert.equal(plainLine('  <b>Dune</b>\n\u202e '), 'b Dune /b');
  for (const bad of ['https://spam.example', 'win at spam.com now']) assert.throws(() => plainLine(bad), /book title/);
  assert.equal(plainLine('מי הזיז את הגבינה שלי?'), 'מי הזיז את הגבינה שלי?');
  await nameBook(db, sticker(), { title: 'ספר ישן', cover_image: 'https://evil.example/x.jpg' });
  assert.deepEqual([sticker().title, sticker().cover_image], ['ספר ישן', '']);
  await assert.rejects(nameBook(db, sticker(), { title: ' ' }), /title of the book/);
});

test('looking up a title lists each book once', async () => {
  assert.deepEqual((await lookUp(db, sticker(), { title: 'Dune' })).books.map((b) => b.title), ['Dune']);
  assert.deepEqual(await lookUp(db, sticker(), { isbn: '12345' }), { books: [] });
});

const scan = (d) => activate(db, sticker(), { scan_id: 'scan-0001', bookcase_id: 'c1', ...d });

test('an admin puts a sticker in a book at a bookcase, and a second send counts once', async () => {
  const saved = await scan({ isbn: '9780441172719', at: new Date(Date.now() - 3600000).toISOString() });
  assert.deepEqual([saved.status, saved.book.title], ['saved', 'Dune']);
  assert.equal((await scan({ isbn: '9780441172719' })).status, 'saved');
  assert.equal(tables.StickerEvent.length, 1);
  assert.equal(tables.StickerEvent[0].created_by, '');
  const page = await stickerPage(db, sticker());
  assert.deepEqual([page.state, page.book.title, page.journey[0].place.name], ['left', 'Dune', 'Bialik Square']);
});

test('a barcode nobody knows needs a title, and a sticker in another book needs a yes', async () => {
  assert.deepEqual(await scan({ isbn: '9789650000001' }), { status: 'no_book' });
  assert.equal(sticker().title, undefined);
  assert.equal((await scan({ isbn: '9789650000001', title: 'אלמונים' })).book.isbn, '9789650000001');
  assert.deepEqual((await scan({ scan_id: 'scan-0002', isbn: '9780441172719' })).status, 'used');
  assert.equal((await scan({ scan_id: 'scan-0002', isbn: '9780441172719', replace: true })).book.title, 'Dune');
});

test('undo puts the sticker back as it was', async () => {
  await scan({ title: 'Emma' });
  await scan({ scan_id: 'scan-0002', title: 'Dune', replace: true });
  await undoActivation(db, sticker(), 'scan-0002');
  assert.equal(sticker().title, 'Emma');
  await undoActivation(db, sticker(), 'scan-0001');
  assert.equal(sticker().title, '');
  assert.equal(tables.StickerEvent.length, 0);
  await undoActivation(db, sticker(), 'scan-0001'); // again changes nothing
});

test('what the camera reads: a sticker, a book, or nothing', () => {
  assert.deepEqual(readScan('HTTPS://SHELF.IS/B/7K3M9QX'), { code: '7K3M9QX' });
  assert.deepEqual(readScan('9789650000001'), { isbn: '9789650000001' });
  for (const other of ['HTTPS://SHELF.IS/BOOKCASES', 'https://evil.example/?u=https://shelf.is/b/7K3M9QX', '7290000000000', '', null]) assert.equal(readScan(other), null);
});

test('without a signal nothing is lost, and it goes out in the order it was scanned', async () => {
  let items = [{ id: 'b', code: 'B', status: 'waiting' }, { id: 'a', code: 'A', status: 'waiting' }]; // newest first
  const onChange = (id, data) => { items = change(items, id, data); };
  assert.equal(await sendWaiting(items, async () => { throw new TypeError('Failed to fetch'); }, onChange), false);
  assert.ok(items.every((i) => i.status === 'waiting'));
  const sent = [];
  assert.equal(await sendWaiting(items, async (i) => { sent.push(i.id); if (i.id === 'a') return { status: 'saved', book: { title: 'Dune' } }; throw Object.assign(new Error('no'), { status: 400 }); }, onChange), true);
  assert.deepEqual(sent, ['a', 'b']);
  assert.deepEqual(items.map((i) => i.status), ['failed', 'saved']);
});

test('a photo sent to Dewey puts a new sticker in a book, and never renames one', async () => {
  assert.deepEqual(await putIn(db, sticker(), { isbn: '9780441172719' }), { status: 'saved', title: 'Dune' });
  assert.match(sticker().cover_image, /openlibrary/);
  assert.equal(tables.StickerEvent[0].created_by, '');
  assert.equal((await putIn(db, sticker(), { isbn: '9780441172719' })).status, 'same');
  assert.deepEqual(await putIn(db, sticker(), { title: 'Emma', typed: true }), { status: 'used', title: 'Dune' });
  assert.equal(sticker().title, 'Dune');
});

test('a book the catalogue lacks needs a title, and a typed one gets its cover only when it is the same book', async () => {
  assert.equal((await putIn(db, sticker(), { isbn: '9789650000004' })).status, 'no_book');
  assert.equal((await putIn(db, sticker(), { title: 'see www.example.com', typed: true })).status, 'no_book');
  await putIn(db, sticker(), { title: 'My own poems', typed: true });
  assert.deepEqual([sticker().title, sticker().isbn, sticker().cover_image], ['My own poems', '', '']);
  Object.assign(sticker(), { title: '' });
  await putIn(db, sticker(), { title: 'dune', typed: true });
  assert.deepEqual([sticker().title, sticker().isbn], ['Dune', '9780441172719']);
});
