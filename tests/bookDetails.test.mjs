import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { findDetails, forgetGuess } = await import('../server/agent/bookDetails.js');

const ISBN = '9781635575637', OTHER = '9780306406157';
const record = (more) => ({ title: 'Piranesi', author: 'Susanna Clarke', isbn13: ISBN, isbn10: '', description: '', cover_image: '', published_year: '2020', publisher: 'Bloomsbury', pages: 272, language: 'eng', subjects: [], edition: '', binding: 'Hardcover', ...more });
const sources = ({ isbns = {}, found = [], web = null } = {}) => {
  const calls = { find: [], web: [] };
  return {
    calls,
    byIsbn: async (isbn) => isbns[isbn] || null,
    find: async (q) => { calls.find.push(q); return typeof found === 'function' ? found(q) : found; },
    search: async (q) => { calls.web.push(q); if (web instanceof Error) throw web; return web ? `Here it is: ${JSON.stringify(web)}` : '{"same_book": false}'; },
  };
};

test('a book with an ISBN gets that edition, and only what it was missing', async () => {
  const s = sources({ isbns: { [ISBN]: record({ description: 'A house with endless halls and tides.' }) } });
  const got = await findDetails({ title: 'Piranesi', author: 'S. Clarke', isbn: ISBN, publisher: 'My own words' }, s);
  assert.equal(got.description, 'A house with endless halls and tides.');
  assert.equal(got.pages, 272);
  for (const k of ['publisher', 'author', 'title', 'isbn', 'needs_isbn']) assert.ok(!(k in got), k);
  assert.deepEqual([...got.details_filled.fields].sort(), ['binding', 'description', 'language', 'pages', 'published_year']);
  assert.equal(s.calls.web.length, 0);
});

test("the description may be another edition's, but not its year or pages", async () => {
  const s = sources({ isbns: { [ISBN]: record({ published_year: '' }) }, found: [record({ isbn13: OTHER, published_year: '1999', pages: 9, description: 'About a house with endless halls and tides.' })] });
  const got = await findDetails({ title: 'Piranesi', author: 'Susanna Clarke', isbn: ISBN }, s);
  assert.equal(got.description, 'About a house with endless halls and tides.');
  assert.equal(got.pages, 272);
  assert.ok(!got.published_year);
});

test('without an ISBN, the likeliest printed edition, marked as a guess', async () => {
  const s = sources({ found: [record({ isbn13: OTHER, binding: 'Audio CD', description: 'Heard.' }), record({ description: 'It is about a house with endless halls.' })] });
  const got = await findDetails({ title: 'Piranesi', author: 'Susanna Clarke' }, s);
  assert.equal(got.isbn, ISBN);
  assert.equal(got.needs_isbn, true);
});

test('the edition of the year the owner gave', async () => {
  const found = [record({ description: 'It is about a house with endless halls.', cover_image: 'https://x/1.jpg' }), record({ isbn13: OTHER, published_year: '2021', description: 'It is about a house with endless halls.' })];
  assert.equal((await findDetails({ title: 'Piranesi', author: 'Susanna Clarke', published_year: '2021' }, sources({ found }))).isbn, OTHER);
});

test("another author's book with that title is not it, nor is a short title without an author", async () => {
  const found = [record({ author: 'Bo Stone', description: 'It is about a house with endless halls.' })];
  assert.deepEqual(await findDetails({ title: 'Piranesi', author: 'Susanna Clarke' }, sources({ found })), {});
  assert.deepEqual(await findDetails({ title: 'Piranesi', author: null }, sources({ found })), {});
});

test('the web, with the cover, when no catalogue knows it', async () => {
  const web = { same_book: true, title: 'Reason to Believe', author: 'Dovid Gottlieb', isbn: '978-1-63557-563-7', published_year: '2017', publisher: 'Mosaica', pages: 250, language: 'en', description: 'Why people <b>believe</b>, and what for. https://x.y' };
  const s = sources({ web });
  const book = { title: 'Reason to Believe', author: 'Rabbi David Gottleib', cover_image: 'https://x/cover.jpg', owner_email: 'dana@example.com', owner_name: 'Dana' };
  const got = await findDetails(book, s);
  assert.deepEqual([got.isbn, got.published_year, got.publisher, got.pages, got.description, got.needs_isbn], [ISBN, '2017', 'Mosaica', 250, 'Why people believe , and what for.', true]);
  assert.ok(!got.author, 'the author they wrote stays');
  assert.deepEqual(s.calls.web[0].file_urls, ['https://x/cover.jpg']);
  assert.doesNotMatch(JSON.stringify(s.calls), /dana/i, 'never whose book it is');
  assert.ok(s.calls.find.includes('Reason to Believe Dovid Gottlieb') === false, 'its ISBN is enough');
});

test("an ISBN from the web that is wrong, or another book's, is left out", async () => {
  const web = { same_book: true, title: 'Reason to Believe', author: 'Dovid Gottlieb', isbn: ISBN, description: 'Why.' };
  const mine = { title: 'Reason to Believe', author: 'David Gottleib' };
  assert.ok(!(await findDetails(mine, sources({ web, isbns: { [ISBN]: record() } }))).isbn);
  assert.ok(!(await findDetails(mine, sources({ web: { ...web, isbn: '9781635575638' } }))).isbn);
  // Then the name on the cover finds it in the catalogue.
  const found = (q) => (q.includes('Dovid') ? [record({ title: 'Reason to Believe', author: 'Dovid Gottlieb', isbn13: OTHER })] : []);
  assert.equal((await findDetails(mine, sources({ web: { ...web, isbn: '' }, found }))).isbn, OTHER);
});

test('a cover that cannot be opened is left out of the search', async () => {
  let n = 0;
  const s = { ...sources(), search: async ({ file_urls = [] }) => { n++; if (file_urls.length) throw new Error('403'); return '{"same_book": true, "description": "What this certain book is about."}'; } };
  assert.equal((await findDetails({ title: 'A', author: 'B', cover_image: 'https://x/c.jpg' }, s)).description, 'What this certain book is about.');
  assert.equal(n, 2);
  await assert.rejects(findDetails({ title: 'A', author: 'B' }, sources({ web: new Error('down') })));
});

test('the real ISBN replaces a guessed edition', () => {
  const filled = { details_filled: { fields: ['isbn', 'pages', 'description'] } };
  assert.deepEqual(forgetGuess({ needs_isbn: true, ...filled }), { isbn: null, pages: null });
  assert.deepEqual(forgetGuess({ needs_isbn: false, ...filled }), {});
});

test("the catalogue's title may have the book's own name after a colon", async () => {
  const web = { same_book: true, title: 'The Hirsch Pirkei Avos', author: 'Samson Raphael Hirsch', isbn: ISBN, description: 'Why.' };
  const isbns = { [ISBN]: record({ title: 'Pirke Avot: Chapters of the Fathers : The Hirsch Pirkei Avos' }) };
  assert.equal((await findDetails({ title: 'The Hirsch Pirkei Avos', author: 'Rav Hirsch' }, sources({ web, isbns }))).isbn, ISBN);
});

test("only this book's own words: no other book, other volume, junk or talk about the search", async () => {
  const about = 'A long enough description of some book or other.';
  const pony = { title: 'The Red Pony Reproducible Activity Book', author: 'Claudia Tillman', isbn: ISBN };
  const from = (r, book) => findDetails(book, sources({ found: [record({ title: book.title, author: book.author, description: about, ...r })] }));
  assert.equal((await from({}, pony)).description, about);
  assert.ok(!(await from({ title: 'Where the Red Fern Grows Reproducible Activity Book' }, pony)).description);
  assert.ok(!(await from({ description: `${about} It covers Volume II.` }, pony)).description);
  assert.ok(!(await from({ description: 'TRN' }, pony)).description);
  const web = { same_book: true, description: `${about} I could not confirm its page count.` };
  assert.ok(!(await findDetails(pony, sources({ web }))).description);
});

test('the edition with the same cover, and "(Author)" is not a name', async () => {
  const s = sources({ found: [record({ isbn13: OTHER, cover_image: 'https://x/other.jpg', description: 'x' }), record({ cover_image: 'https://x/mine.jpg' })] });
  const got = await findDetails({ title: 'Piranesi ', author: ' Susanna Clarke (Author) ', cover_image: 'https://x/mine.jpg' }, s);
  assert.equal(got.isbn, ISBN);
  assert.equal(s.calls.find[0], 'Piranesi Susanna Clarke');
});
