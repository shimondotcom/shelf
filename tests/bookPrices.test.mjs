// What a book costs new, from ISBNdb: listPrice in functions/shared/isbndb.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listPrice } from '../server/shared/isbndb.js';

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
