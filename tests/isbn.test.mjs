// Books by their ISBN when the catalogues don't know it, and ISBNs typed or asked about
// (server/agent/isbnTalk.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { handleMessage, pickMatch } = await import('../server/agent/conversation.js');
const { readIsbn, slipped, untitled } = await import('../server/agent/isbnTalk.js');
const { bookByIsbn } = await import('../server/shared/isbndb.js');
const { saveReading, listReading } = await import('../server/shared/reading.js');

const ISBN = '9780306406157'; // no catalogue has it
const KNOWN = '9781635575637';
const ME = { id: 'u', email: 'me@example.com' };
const book = (b) => ({ title: '', author: '', isbn: '', visible_text: '', looks: '', confidence: 'high', box: null, ...b });
const back = book({ title: `ISBN ${ISBN}`, isbn: ISBN, confidence: 'low' });

function setup({ classify = {} } = {}) {
  const shelf = [];
  const readings = [];
  const fits = (r, q) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : r[k] === v));
  const table = (rows) => ({
    filter: async (q) => rows.filter((r) => fits(r, q)).map((r) => ({ ...r })),
    create: async (d) => { const r = { id: `r${rows.length + 1}`, ...d }; rows.push(r); return { ...r }; },
    update: async (id, d) => ({ ...Object.assign(rows.find((r) => r.id === id), d) }),
  });
  const db = { Book: table(shelf), Reading: table(readings) };
  let state = {};
  let seen = [];
  const deps = {
    loadState: async () => structuredClone(state),
    saveState: async (_, s) => { state = structuredClone(s); },
    identify: async () => ({ books: structuredClone(seen), unreadable_count: 0 }),
    lookup: async (qs) => qs.map(() => ({ found: false })),
    lookupIsbn: async (isbns) => isbns.map((i) => (i === KNOWN ? { found: true, title: 'Piranesi', author: 'Susanna Clarke', isbn13: KNOWN, pages: 272 } : { found: false })),
    classify: async () => ({ intent: 'other', ...classify }),
    findBooks: async () => ({ mine: [], elsewhere: 0 }),
    findEdition: async () => null,
    existingBooks: async () => shelf.map((b) => ({ ...b })),
    myBooks: async () => shelf.map((b) => ({ ...b })),
    borrowedBooks: async () => [],
    addBooks: async (_, books) => {
      for (const b of books) shelf.push({ id: `b${shelf.length + 1}`, owner_email: ME.email, status: 'available', title: b.title, author: b.author, isbn: b.isbn13, pages: b.pages, needs_isbn: b.needs_isbn });
      return { added: books.map((b, i) => ({ ...b, id: shelf[shelf.length - books.length + i].id })), failed: [] };
    },
    updateBook: async (id, b) => Object.assign(shelf.find((x) => x.id === id), { title: b.title, isbn: b.isbn13, needs_isbn: false, ...(b.pages && { pages: b.pages }) }),
    reading: (u) => listReading(db, u),
    saveReading: (u, ask) => saveReading(db, u, ask),
  };
  const send = async (text, photo) => {
    seen = photo ? [photo] : [];
    const { replies } = await handleMessage({ user: ME, text, images: photo ? [{}] : [] }, deps);
    return replies.map((r) => r.text || r).join('\n');
  };
  return { send, shelf, readings, state: () => state };
}
const cover = book({ title: 'Night Birds', author: 'Ann Lee' });

test('the back of the book being read fills in its ISBN and pages', async () => {
  const s = setup({ classify: { intent: 'reading', page: 20 } });
  assert.match(await s.send("I'm reading this and I'm on page 20", cover), /Night Birds: page 20[^]*How many pages/);
  const reply = await s.send("177. Here's the ISBN", back);
  assert.match(reply, /that's the ISBN of Night Birds[^]*page 20 of 177[^]*your own copy/);
  assert.equal(s.readings.length, 1);
  await s.send('yes');
  assert.deepEqual([s.shelf[0].title, s.shelf[0].isbn, s.shelf[0].pages], ['Night Birds', ISBN, 177]);
});

test('"add to my library" with the page puts it on the shelf, and the back fills it in', async () => {
  const s = setup({ classify: { intent: 'reading', page: 20, add_to_shelf: true } });
  const first = await s.send("I'm reading this add to my library. And note I'm on page 20", cover);
  assert.match(first, /✓ Added Night Birds\.[^]*page 20[^]*How many pages/);
  assert.equal(s.readings[0].book_id, s.shelf[0].id);
  await s.send("177. Here's the ISBN", back);
  assert.deepEqual([s.shelf.length, s.shelf[0].isbn, s.shelf[0].pages, s.readings[0].pages, s.readings[0].page], [1, ISBN, 177, 177, 20]);
  assert.match(await s.send('can you understand this isbn via look up?'), new RegExp(`${ISBN} is saved with Night Birds`));
});

test('an ISBN no catalogue has: he asks for the title and keeps the number', async () => {
  const s = setup();
  assert.match(await s.send('', back), new RegExp(`I read the ISBN ${ISBN}.*What's the title`));
  assert.match(await s.send('can you look up this isbn?'), /What's the title/);
  assert.match(await s.send('Night Birds by Ann Lee'), /✓ Added Night Birds/);
  assert.deepEqual([s.shelf[0].title, s.shelf[0].author, s.shelf[0].isbn], ['Night Birds', 'Ann Lee', ISBN]);
  // Or a photo of the front answers it.
  const p = setup();
  await p.send('', back);
  await p.send('', cover);
  assert.deepEqual([p.shelf[0].title, p.shelf[0].isbn], ['Night Birds', ISBN]);
  // A decoded barcode on its own never becomes a book called "ISBN 978…".
  const q = setup();
  await q.send('', { ...back, confidence: 'high' });
  assert.equal(q.shelf.length, 0);
});

test('anything else he is told instead of the title is not a title', async () => {
  for (const words of ['no', 'thanks', 'help', 'books', 'how does this work?', 'anyone have Dune?']) {
    const s = setup();
    await s.send('', back);
    await s.send(words);
    assert.equal(s.shelf.length, 0, words);
  }
});

test('a typed ISBN is looked up and added after a yes', async () => {
  const s = setup();
  assert.match(await s.send('978-1-63557-563-7'), /That looks like Piranesi by Susanna Clarke\./);
  assert.equal(s.shelf.length, 0);
  assert.match(await s.send('yes'), /✓ Added Piranesi/);
  assert.match(await s.send(`isbn ${KNOWN}`), /already on your shelf/);
  assert.match(await s.send(`isbn ${ISBN}`), /What's the title/);
  assert.match(await s.send('isbn 9780306406158'), /doesn't add up/);
  assert.match(await setup().send('can you look up an isbn?'), /Send me the ISBN/);
});

test('a different book sent while talking about one is added on its own', async () => {
  const s = setup({ classify: { intent: 'reading', page: 20 } });
  await s.send("I'm reading this and I'm on page 20", cover);
  await s.send('', book({ title: `ISBN ${KNOWN}`, isbn: KNOWN }));
  assert.deepEqual(s.shelf.map((b) => b.title), ['Piranesi']);
  assert.equal(s.readings[0].title, 'Night Birds');
});

test('what counts as an ISBN', () => {
  assert.deepEqual(readIsbn('ISBN 0-306-40615-2'), { isbn: ISBN });
  assert.deepEqual(readIsbn('0-306-40615-2'), { isbn: ISBN });
  assert.deepEqual(readIsbn(ISBN), { isbn: ISBN });
  assert.equal(readIsbn('0306406152'), null); // could be a phone number
  assert.equal(readIsbn('+972541234567'), null);
  assert.equal(readIsbn('page 120'), null);
});

test('an ISBN that ISBNdb lacks is looked up in Open Library', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => (String(url).includes('openlibrary.org')
      ? new Response(JSON.stringify({ [`ISBN:${ISBN}`]: { title: 'Night Birds' } }), { status: 200 })
      : new Response('{}', { status: 404 }));
    assert.equal((await bookByIsbn('key', ISBN)).title, 'Night Birds');
    globalThis.fetch = async (url) => { if (String(url).includes('openlibrary.org')) throw new Error('down'); return new Response('{}', { status: 404 }); };
    assert.equal(await bookByIsbn('key', ISBN), null);
  } finally { globalThis.fetch = real; }
});

test('the word ISBN on the back of a book is not its title', () => {
  for (const title of ['ISBN 9780306406157', 'ISBN 978-0-306-40615-7', 'ISBN: 0-306-40615-2', 'isbn-13: 978 0 306 40615 7', 'ISBN 0-8044-2957-X', 'ISBN']) assert.equal(untitled({ title }), true, title);
  for (const title of ['1984', 'Dune ISBN 9780306406157', 'The ISBN Story', 'Isbn and Me']) assert.equal(untitled({ title }), false, title);
  // The catalogue has a book called just that, and it fits every such text.
  const found = { found: true, title: 'Isbn', author: 'QA', matches: [{ title: 'Isbn', author: 'QA' }] };
  assert.equal(pickMatch({ title: 'Night Press ISBN 978-0-306-40615-7', author: '' }, found), null);
});

test('the back of the book he just added from its cover: he asks whether it is that one', async () => {
  const start = async () => { const s = setup(); await s.send('', cover); assert.equal(s.shelf[0].needs_isbn, true); return s; };
  const s = await start();
  assert.match(await s.send('', back), /Is it Night Birds\? Reply yes/);
  assert.match(await s.send('yes'), /that's the ISBN of Night Birds/);
  assert.deepEqual(s.shelf.map((b) => [b.title, b.isbn]), [['Night Birds', ISBN]]);
  // Another book: a no asks for the title, and a title adds that one.
  const o = await start();
  await o.send('', back);
  assert.match(await o.send('no'), /What's the title\?/);
  assert.match(await o.send('Quiet Hills by Sam Roe'), /✓ Added Quiet Hills/);
  assert.deepEqual(o.shelf.map((b) => [b.title, b.isbn || '']), [['Night Birds', ''], ['Quiet Hills', ISBN]]);
});

test('the back of a book already on the shelf, also after other photos', async () => {
  // "It's already on your shelf", another photo, and then its back.
  const s = setup();
  s.shelf.push({ id: 'n', title: 'Night Birds', author: 'Ann Lee', isbn: '9781402894626', needs_isbn: true });
  assert.match(await s.send('', cover), /already on your shelf/);
  await s.send('', book({ visible_text: 'blurry', confidence: 'low' }));
  assert.match(await s.send('Here is the isbn', back), /Is it Night Birds\? Reply yes/);
  assert.match(await s.send('yes'), /that's the ISBN of Night Birds/);
  assert.deepEqual([s.shelf.length, s.shelf[0].isbn, s.shelf[0].needs_isbn], [1, ISBN, false]);
  // Sent again, there's nothing left to ask.
  assert.match(await s.send('', back), /already on your shelf/);
  assert.equal(s.state().isbn_ask, null);
});

test('an ISBN he had worked out himself is right when the back says the same', async () => {
  const s = setup();
  s.shelf.push({ id: 'n', title: 'Night Birds', author: 'Ann Lee', isbn: ISBN, needs_isbn: true });
  assert.match(await s.send('', back), /that's the ISBN of Night Birds/);
  assert.deepEqual([s.shelf.length, s.shelf[0].isbn, s.shelf[0].needs_isbn], [1, ISBN, false]);
});

test('an ISBN read with a digit skipped is not saved over the right one', async () => {
  const [right, misread] = ['9792577444264', '9792577442642'];
  assert.equal(slipped(misread, right), true);
  assert.equal(slipped('9780306406157', '9780306406164'), false); // two books by one publisher
  const s = setup();
  s.shelf.push({ id: 'n', title: 'Night Birds', author: 'Ann Lee', isbn: right, needs_isbn: true });
  assert.match(await s.send('', book({ title: `ISBN ${misread}`, isbn: misread, confidence: 'low' })), /Is it Night Birds\?/);
  await s.send('yes');
  assert.deepEqual([s.shelf.length, s.shelf[0].isbn], [1, right]);
});

test('a barcode with a shadow across it is still read', async () => {
  const { default: sharp } = await import('sharp');
  const { findIsbnBarcodes } = await import('../server/agent/barcodes.js');
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const flip = (c) => c.replace(/./g, (b) => 1 - b);
  const digits = [...ISBN].map(Number);
  const parity = 'LGGLGL'; // for a first digit of 9
  const left = digits.slice(1, 7).map((d, i) => (parity[i] === 'L' ? L[d] : [...flip(L[d])].reverse().join('')));
  const bits = `101${left.join('')}01010${digits.slice(7).map((d) => flip(L[d])).join('')}101`;
  const bars = [...bits].map((b, i) => (b === '1' ? `<rect x="${150 + i * 6}" y="200" width="6" height="300"/>` : '')).join('');
  // In the shade the paper is darker than the bars are in the sun.
  const photo = (paper, ink) => `<rect width="900" height="700" fill="#a65"/><rect x="60" y="150" width="780" height="400" fill="${paper}"/><g fill="${ink}">${bars}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700">${photo('#fffef0', '#8a8878')}
    <clipPath id="c"><path d="M0 0H300L470 700H0Z"/></clipPath><g clip-path="url(#c)">${photo('#77749a', '#0c0c10')}</g></svg>`;
  const data = await sharp(Buffer.from(svg)).blur(1.5).jpeg({ quality: 85 }).toBuffer();
  assert.deepEqual((await findIsbnBarcodes({ data })).map((c) => c.isbn), [ISBN]);
});
