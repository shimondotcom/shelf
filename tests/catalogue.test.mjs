import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchBooks, bookByIsbn, mapBook } from '../server/shared/isbndb.js';

// Without an ISBNdb key, lookups go to Open Library. Stub fetch with its response shapes.
function stubFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    for (const [match, body] of routes) {
      if (String(url).includes(match)) return new Response(JSON.stringify(body), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return calls;
}

test('search falls back to Open Library without a key', async () => {
  const calls = stubFetch([['openlibrary.org/search.json', { docs: [{
    title: 'Piranesi', author_name: ['Susanna Clarke'], first_publish_year: 2020,
    isbn: ['1635575636', '9781635575637'], cover_i: 10313937, publisher: ['Bloomsbury'],
    number_of_pages_median: 272, subject: ['Fantasy'], language: ['eng'],
  }] }]]);
  const books = await searchBooks(undefined, 'Piranesi Susanna Clarke');
  assert.match(calls[0], /q=Piranesi%20Susanna%20Clarke/);
  const b = mapBook(books[0]);
  assert.equal(b.title, 'Piranesi');
  assert.equal(b.author, 'Susanna Clarke');
  assert.equal(b.isbn13, '9781635575637');
  assert.equal(b.isbn10, '1635575636');
  assert.equal(b.published_year, '2020');
  assert.equal(b.cover_image, 'https://covers.openlibrary.org/b/id/10313937-L.jpg');
});

test('ISBN lookup falls back to Open Library without a key', async () => {
  stubFetch([['openlibrary.org/api/books', { 'ISBN:9781635575637': {
    title: 'Piranesi', authors: [{ name: 'Susanna Clarke' }], publish_date: 'Sep 15, 2020',
    publishers: [{ name: 'Bloomsbury' }], number_of_pages: 272,
    cover: { large: 'https://covers.openlibrary.org/b/id/10313937-L.jpg' },
    identifiers: { isbn_13: ['9781635575637'], isbn_10: ['1635575636'] },
  } }]]);
  const b = mapBook(await bookByIsbn(undefined, '9781635575637'));
  assert.equal(b.title, 'Piranesi');
  assert.equal(b.author, 'Susanna Clarke');
  assert.equal(b.published_year, '2020');
  assert.equal(b.pages, 272);
  assert.equal(await bookByIsbn(undefined, '9780000000002'), null);
});

test('uses ISBNdb when a key is set', async () => {
  const calls = stubFetch([['api2.isbndb.com/books/', { books: [{ title: 'Piranesi', authors: ['Susanna Clarke'] }] }]]);
  const books = await searchBooks('key', 'Piranesi');
  assert.match(calls[0], /api2\.isbndb\.com/);
  assert.equal(books[0].title, 'Piranesi');
});
