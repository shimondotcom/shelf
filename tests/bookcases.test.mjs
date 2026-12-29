import test from 'node:test';
import assert from 'node:assert/strict';
import { bookcaseName, bookcasePlace, metersBetween, searchBookcases, sortBookcases } from '../src/lib/bookcases.js';
import { allBookcases, findBookcase, publicBookcase } from '../server/shared/bookcases.js';

const bialik = { id: 'a', name: 'Bialik Square', name_he: 'כיכר ביאליק', address: 'Bialik Street', address_he: 'ביאליק', city: 'Tel Aviv-Yafo', city_he: 'תל אביב–יפו', lat: 32.0727, lng: 34.7707 };
const unnamed = { id: 'b', address_he: 'רחוב הרצל', city: 'Haifa', city_he: 'חיפה', lat: 32.81, lng: 34.99 };

test('a bookcase goes by its name in the reader\'s language, else its street', () => {
  assert.equal(bookcaseName(bialik, 'he'), 'כיכר ביאליק');
  assert.equal(bookcaseName(bialik, 'fr'), 'Bialik Square');
  assert.equal(bookcaseName(unnamed, 'en'), 'רחוב הרצל');
  assert.equal(bookcasePlace(unnamed, 'en'), 'Haifa');
  assert.equal(bookcaseName({ lat: 1, lng: 1 }, 'en'), '');
});

test('search finds a city or street in either language, with or without the hyphen', () => {
  for (const q of ['tel aviv yafo', 'תל אביב', 'bialik tel', 'ביאליק']) assert.deepEqual(searchBookcases([bialik, unnamed], q), [bialik], q);
  assert.equal(searchBookcases([bialik, unnamed], ' ').length, 2);
  assert.equal(searchBookcases([bialik, unnamed], 'eilat').length, 0);
});

test('the nearest comes first', () => {
  const [first] = sortBookcases([bialik, unnamed], { lat: 32.8, lng: 35 }, 'en');
  assert.equal(first.id, 'b');
  assert.ok(Math.abs(metersBetween(bialik, unnamed) - 84500) < 1500);
});

test('the list leaves out empty fields and anything internal', () => {
  assert.deepEqual(publicBookcase({ id: 'a', lat: 1, lng: 2, about: null, hours: '', created_by: 'x', source: 'y', gone: false, extra: {} }), { id: 'a', lat: 1, lng: 2 });
});

test('the list joins OpenStreetMap\'s bookcases with ours, and a gone one can still be named', async () => {
  const rows = [{ id: 'ours', name: 'Ours', lat: 32, lng: 34.8, gone: false }, { id: 'old', name: 'Old', lat: 32, lng: 34.8, gone: true }];
  const api = { asServiceRole: { entities: { Bookcase: { list: async () => rows, filter: async (q) => rows.filter((r) => Object.entries(q).every(([k, v]) => r[k] === v)) } } } };
  const all = await allBookcases(api);
  assert.ok(all.length > 50 && all.some((b) => b.id === 'ours') && !all.some((b) => b.id === 'old'));
  assert.equal(new Set(all.map((b) => b.id)).size, all.length);
  assert.equal((await findBookcase(api, 'old')).gone, true);
  assert.equal((await findBookcase(api, all[0].id)).id, all[0].id);
  assert.equal(await findBookcase(api, 'nope'), null);
});
