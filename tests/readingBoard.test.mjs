import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { readingBoard } = await import('../server/shared/readingBoard.js');
const { readSince, saveReading } = await import('../server/shared/reading.js');

const NOW = new Date('2026-12-20T12:00:00Z');
const users = ['ana', 'ben', 'cleo'].map((n) => ({ email: `${n}@x.com`, full_name: n }));
const [ana, ben, cleo] = users;

function world(tables = {}) {
  const db = {
    User: users,
    GroupMembership: users.map((u) => ({ id: `m-${u.full_name}`, group_id: 'g1', user_email: u.email, user_name: u.full_name, status: 'active' })),
    Reading: [], Book: [], ...tables,
  };
  const fits = (row, q) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(row[k]) : v?.$gte ? row[k] >= v.$gte : row[k] === v));
  const entities = Object.fromEntries(Object.entries(db).map(([name, rows]) => [name, {
    filter: async (q) => rows.filter((r) => fits(r, q)).map((r) => structuredClone(r)),
    update: async (id, patch) => structuredClone(Object.assign(rows.find((r) => r.id === id), patch)),
    create: async (row) => { const r = { id: `r${rows.length + 1}`, ...row }; rows.push(r); return structuredClone(r); },
  }]));
  const act = (user, action, more = {}) => readingBoard({ asServiceRole: { entities } }, user, { group_id: 'g1', action, ...more }, NOW);
  return { db, entities, act };
}
const row = (user, more) => ({ id: `r-${user.full_name}`, user_email: user.email, title: 'Dune', status: 'reading', read_at: '2026-12-20T08:00:00Z', log: [], ...more });

test('counts pages from where each day began, and only the days asked for', () => {
  const log = [{ day: '2026-12-10', page: 50 }, { day: '2026-12-15', page: 80 }, { day: '2026-12-16', page: 100, from: 85 }, { day: '2026-12-17', page: 30, from: 30 }];
  assert.deepEqual(readSince([{ log }], '2026-12-14'), { pages: 45, days: 3, books: 1 });
  assert.deepEqual(readSince([{ log: [{ day: '2026-12-15', page: 142 }] }], '2026-12-14'), { pages: 0, days: 1, books: 1 }, 'a first page is only a start');
  assert.deepEqual(readSince([], '2026-12-14'), { pages: 0, days: 0, books: 0 });
});

test('saving pages keeps what was read that day, through a correction too', async () => {
  const w = world();
  const save = (page, at) => saveReading(w.entities, ana, { action: 'update', page, ...(w.db.Reading[0] ? { id: w.db.Reading[0].id } : { title: 'Dune' }) }, new Date(at));
  const read = () => readSince(w.db.Reading, '2026-12-14').pages;
  await save(100, '2026-12-18T08:00:00Z');
  assert.equal(read(), 0);
  await save(120, '2026-12-18T20:00:00Z');
  assert.equal(read(), 20);
  await save(400, '2026-12-19T20:00:00Z');
  await save(140, '2026-12-19T20:01:00Z');
  assert.equal(read(), 40);
});

test('nobody is on the board or sees it until they join, and only members can', async () => {
  const w = world({ Reading: [row(ben, { log: [{ day: '2026-12-19', page: 90, from: 10 }] })] });
  assert.deepEqual(await w.act(ana), { joined: false, count: 0, people: [] });
  await w.act(ben, 'join');
  assert.deepEqual(await w.act(ana), { joined: false, count: 1, people: [] });
  assert.equal((await w.act(ana, 'clap', { member_id: 'm-ben' })).status, 400);
  assert.equal((await w.act({ email: 'zed@x.com' }, 'join')).status, 403);
  const seen = await w.act(ana, 'join');
  assert.deepEqual(seen.people.map((p) => [p.name, p.pages, p.days, p.isMe]), [['ben', 80, 1, false], ['ana', 0, 0, true]]);
  assert.equal((await w.act(ana, 'leave')).joined, false);
  assert.deepEqual((await w.act(ben)).people.map((p) => p.name), ['ben']);
});

test('the books show only when its reader turns that on, and never a private one', async () => {
  const w = world({ Reading: [row(ben, { book_id: 'b1', held: true }), row(ben, { id: 'r2', title: 'Sapiens' })], Book: [{ id: 'b1', title: 'Dune', status: 'personal' }] });
  await w.act(ana, 'join');
  await w.act(ben, 'join');
  const books = async () => (await w.act(ana)).people.find((p) => p.name === 'ben').books;
  assert.deepEqual(await books(), []);
  assert.doesNotMatch(JSON.stringify(await w.act(ana)), /Dune/);
  await w.act(ben, 'show_book');
  assert.deepEqual(await books(), ['Dune', 'Sapiens']);
  w.db.Book[0].only_me = true;
  assert.deepEqual(await books(), ['Sapiens']);
  w.db.Book[0].only_me = false;
  await w.act(ben, 'hide_book');
  assert.deepEqual(await books(), []);
});

test('one 👏 from each person, which can be taken back and fades after a week', async () => {
  const w = world();
  for (const u of users) await w.act(u, 'join');
  await w.act(ana, 'clap', { member_id: 'm-ben' });
  await w.act(ana, 'clap', { member_id: 'm-ben' });
  await w.act(cleo, 'clap', { member_id: 'm-ben' });
  const bens = async (who) => (({ claps, clapped }) => ({ claps, clapped }))((await w.act(who)).people.find((p) => p.name === 'ben'));
  assert.deepEqual(await bens(ana), { claps: 2, clapped: true });
  await w.act(ana, 'unclap', { member_id: 'm-ben' });
  assert.deepEqual(await bens(ana), { claps: 1, clapped: false });
  assert.equal((await w.act(ben, 'clap', { member_id: 'm-ben' })).status, 400, 'not for yourself');
  w.db.GroupMembership[1].claps = [{ from: 'm-cleo', day: '2026-12-13' }];
  assert.equal((await bens(ana)).claps, 0);
});

test('a WhatsApp-only address stays hidden', async () => {
  const w = world();
  Object.assign(w.db.GroupMembership[1], { user_email: '972500000000@phone.shelf.is', user_name: '972500000000@phone.shelf.is' });
  await w.act({ email: '972500000000@phone.shelf.is' }, 'join');
  assert.doesNotMatch(JSON.stringify(await w.act(ana, 'join')), /phone\.shelf|97250/);
});
