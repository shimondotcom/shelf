import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const src = new URL('../src/', import.meta.url).pathname;
const { outputFiles } = await build({
  stdin: { contents: 'export { knownShelves } from "@/lib/nearby";', resolveDir: src },
  bundle: true, write: false, format: 'esm', platform: 'node',
  plugins: [{
    name: 'stubs',
    setup(b) {
      b.onResolve({ filter: /^@\/(api\/client|i18n)$/ }, ({ path }) => ({ path, namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const api = {}; export const t = (s) => s; export const tn = (n, one, many) => (n === 1 ? one : many);' }));
      b.onResolve({ filter: /^@\// }, ({ path }) => ({ path: `${src}${path.slice(2)}.js` }));
    },
  }],
});
const { knownShelves } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

const club = { id: 'g1', name: 'Book club' };
const swap = { id: 'g2', name: 'Book swap' };
const book = (id, ownerName, source, groups = []) => ({ id, ownerName, source, groups });

test('everyone they know is there once, and a friend counts in their group too', () => {
  const known = knownShelves([
    book('1', 'Maya', 'friend', [club]), book('2', 'Maya', 'friend', [club]), book('3', 'Dan', 'friend'),
    book('4', 'Ruth', 'group', [club, swap]), book('5', 'R.B.', 'nearby'),
  ]);
  assert.deepEqual([known.shelves.length, known.books], [3, 4]);
  assert.deepEqual(known.parts.map((p) => p.title), ['Friends', 'Book club', 'Book swap']);
  const inPart = (id) => known.list.filter((b) => b.in.includes(id)).map((b) => b.id);
  assert.deepEqual([inPart('friends'), inPart('g1'), inPart('g2')], [['1', '2', '3'], ['1', '2', '4'], ['4']]);
  assert.deepEqual([...known.list[0].tags], ['Friend', 'Book club']);
});

test('nobody they know has books: no row', () => {
  assert.equal(knownShelves([book('5', 'R.B.', 'nearby')]), null);
});
