// What a book costs new, from ISBNdb: listPrice in functions/shared/isbndb.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listPrice } from '../server/shared/isbndb.js';
import { bookWorth } from '../server/shared/bookWorth.js';

const answer = (status, body) => { globalThis.fetch = async () => new Response(JSON.stringify(body || {}), { status }); };

test('reads the list price, written as a number or as text', async () => {
  answer(200, { book: { msrp: 18.99 } });
  assert.equal(await listPrice('k', '9780307455598'), 18.99);
  answer(200, { book: { msrp: '$1,018.50' } });
  assert.equal(await listPrice('k', '9780307455598'), 1018.5);
});

test('no price is null, and a failure is not taken for one', async () => {
  for (const msrp of [undefined, null, '', '0.00', 0]) {
    answer(200, { book: { msrp } });
    assert.equal(await listPrice('k', '9780307455598'), null);
  }
  answer(404);
  assert.equal(await listPrice('k', '9780307455598'), null);
  answer(500);
  await assert.rejects(listPrice('k', '9780307455598'));
});

test('the worth of all books: the average for those without a price, rounded down', () => {
  const books = Array.from({ length: 100 }, (_, i) => ({ owner_email: `p${i % 5}@x.com`, ...(i < 50 && { list_price: 25 }) }));
  assert.equal(bookWorth(books), 2000); // 100 × $25 = $2,500
  assert.equal(bookWorth([...books, { owner_email: 'p1@x.com', only_me: true, list_price: 90000 }]), 2000, 'hidden books are left out');
  assert.equal(bookWorth(books.map((b) => ({ ...b, owner_email: 'one@x.com' }))), null, "never one person's shelf");
  assert.equal(bookWorth(books.slice(1)), null, 'too few prices');
});
