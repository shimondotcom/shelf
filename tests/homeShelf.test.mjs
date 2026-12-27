// Nobody makes a shelf first: the first book, or saying where they are, does it (homeShelf.ts).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
let tables;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset'].includes(k)) return true;
  if (v.startsWith('eq.')) return String(row[k]) === v.slice(3);
  if (v.startsWith('in.(')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(row[k]));
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  if (init.method === 'POST') {
    const added = [JSON.parse(init.body)].flat();
    if (added.some((a) => a.id && rows.some((r) => r.id === a.id))) return json({ code: '23505', message: 'duplicate key value' }, 409);
    for (const a of added) rows.push({ id: `x${rows.length + 1}`, ...a });
    return reply(rows.slice(-added.length));
  }
  return reply(rows.filter((r) => matches(r, url.searchParams)));
};
const { invokeFunction, setRegistry } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
setRegistry(handlers);

const setUp = (libraries = []) => {
  tables = {
    users: [{ id: 'u1', email: 'dana@example.com', full_name: 'Dana', username: 'dana', locale: 'he', extra: {} }, { id: 'u2', email: 'lee@example.com', extra: {} }],
    libraries,
  };
};
const add = (bookData, actorEmail = 'dana@example.com') => invokeFunction('createBook', { bookData }, { actorEmail });

test('a first book makes the shelf at home, and the next one goes on it too', async () => {
  setUp();
  const { data } = await add({ title: 'Dune' });
  assert.equal(tables.libraries.length, 1);
  const [shelf] = tables.libraries;
  assert.deepEqual([shelf.name, shelf.category, shelf.owner_email, shelf.owner_username, shelf.is_public], ['בית', 'home', 'dana@example.com', 'dana', false]);
  assert.equal(data.book.library_id, shelf.id);
  assert.equal((await add({ title: 'Sapiens' })).data.book.library_id, shelf.id);
  assert.equal(tables.libraries.length, 1);
});

test('two first books at the same moment make one shelf', async () => {
  setUp();
  await Promise.all([add({ title: 'Dune' }), add({ title: 'Sapiens' })]);
  assert.equal(tables.libraries.length, 1);
  assert.deepEqual(tables.books.map((b) => b.library_id), ['home-u1', 'home-u1']);
});

test('a shelf someone already has is used, and nobody can add to another person\'s', async () => {
  setUp([{ id: 'old', name: 'My books', owner_email: 'dana@example.com', created_date: '2026-01-01' }]);
  assert.equal((await add({ title: 'Dune' })).data.book.library_id, 'old');
  assert.equal(tables.libraries.length, 1);
  await assert.rejects(add({ title: 'Dune', library_id: 'old' }, 'lee@example.com'), (e) => e.status === 403);
});

test('forgetting a place that was never given makes no shelf', async () => {
  setUp();
  assert.deepEqual((await invokeFunction('setArea', { place: '' }, { actorEmail: 'dana@example.com' })).data, { area: '' });
  assert.equal(tables.libraries.length, 0);
});
