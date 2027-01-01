// A book to borrow, for someone who just added theirs (server/agent/suggest.js).
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

const tables = {};
const matches = (row, params) => [...params].every(([k, v]) => {
  const have = String(row[k] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input) => {
  const url = new URL(String(input?.url || input));
  const rows = tables[url.pathname.split('/').pop()] || [];
  return new Response(JSON.stringify(rows.filter((r) => matches(r, url.searchParams))), { headers: { 'content-type': 'application/json' } });
};

const { handleMessage } = await import('../server/agent/conversation.js');
const { pickNext } = await import('../server/agent/suggest.js');
const { shelfDeps } = await import('../server/agent/deps.js');
const { learnRow } = await import('../server/agent/learn.js');
const { summarize } = await import('../server/shared/deweyReport.js');

const DAY = 86400000;
const PIRANESI = { book_id: 'p', title: 'Piranesi', author: 'Susanna Clarke', owner: 'Dana', source: 'group', group_name: 'Book club', group_id: 'g', status: 'available' };
const EMMA = { book_id: 'e', title: 'Emma', author: 'Jane Austen', owner: 'Sam', source: 'friend', status: 'available' };

function chat({ free = [PIRANESI, EMMA], wishes = [], state = {}, covers = false, pick, lang = 'en' } = {}) {
  const c = { shelf: [], asked: [], picks: [], rows: [], at: Date.parse('2027-01-05T10:00:00Z') };
  let saved = { lang, updated_at: '2026-12-20T10:00:00Z', ...state };
  const user = { id: 'u', email: 'noa@example.com', full_name: 'Noa Levi', locale: lang };
  const deps = {
    now: () => new Date(c.at),
    identify: async (image) => image.seen,
    lookup: async (qs) => qs.map((q) => ({ found: true, ...q, cover_image: covers ? '' : 'c.jpg', matches: [] })),
    addBooks: async (_u, books) => { const added = books.map((b) => ({ ...b, id: `b${c.shelf.push(b)}` })); added.forEach((b, i) => { c.shelf[c.shelf.length - added.length + i] = b; }); return { added, failed: [] }; },
    existingBooks: async () => [...c.shelf],
    photoCover: async () => '', coversAsked: async () => {}, fixBook: async (id, b) => { Object.assign(c.shelf.find((x) => x.id === id), b); },
    friendInvite: async () => ({}),
    suggestable: async () => free,
    pickNext: async (added, books) => { c.picks.push(books.map((b) => b.title)); return pick ? pick(books) : { book: books[0], why: 'a dreamlike mystery' }; },
    wishes: async () => wishes,
    findBooks: async () => ({ mine: [], elsewhere: 0 }),
    requestBorrow: async (_u, o) => { c.asked.push(o.book_id); },
    record: async (u, e) => { c.rows.push(learnRow(u, e)); },
    loadState: async () => structuredClone(saved), saveState: async (_u, s) => { saved = structuredClone(s); },
  };
  c.state = () => saved;
  c.say = async (text, seen) => {
    const { replies } = await handleMessage({ user, text, images: seen ? seen.map((s) => ({ seen: s })) : [] }, deps);
    return replies.map((r) => r.text || r).join('\n');
  };
  return c;
}
const photo = (...titles) => [{ books: titles.map((title) => ({ title, author: 'Ann Author', confidence: 'high', side: 'front' })), unreadable_count: 0 }];
const OFFER = /One you might like: Piranesi by Susanna Clarke \(a dreamlike mystery\)\. Dana \(Book club\) has it\. Want me to ask to borrow it\?$/;

test('a suggestion ends the answer to their photo, and a yes asks the owner', async () => {
  const c = chat();
  const r = await c.say('', photo('Dune', 'Sapiens'));
  assert.match(r, /✓ Added 2 books/);
  assert.match(r, OFFER);
  assert.ok(!r.includes('invite'), 'one question at a time');
  assert.deepEqual(c.asked, []);
  assert.match(await c.say('yes'), /Asked Dana for Piranesi/);
  assert.deepEqual(c.asked, ['p']);
  assert.equal(c.state().offer, null);
  const s = summarize(c.rows);
  assert.deepEqual([s.suggested, s.taken], [1, 1]);
});

test('a no, a number or something else asks nobody', async () => {
  for (const words of ['no', 'no thanks', '1', 'thanks']) {
    const c = chat();
    await c.say('', photo('Dune', 'Sapiens'));
    await c.say(words);
    assert.deepEqual(c.asked, [], words);
  }
  const c = chat({ state: { lend_ask: { until: Date.parse('2027-02-01') } } });
  await c.say('', photo('Dune', 'Sapiens'));
  assert.match(await c.say('no'), /I won't ask/);
  await c.say('yes');
  assert.deepEqual(c.asked, []);
});

test('once a week, the next day after a yes, and never the same book twice', async () => {
  const c = chat();
  await c.say('', photo('Dune', 'Sapiens'));
  await c.say('no');
  c.at += 6 * DAY;
  assert.doesNotMatch(await c.say('', photo('Ulysses', 'Dubliners')), /might like/);
  c.at += 2 * DAY;
  assert.match(await c.say('', photo('Persuasion', 'Middlemarch')), /Emma/);
  await c.say('yes');
  c.at += 2 * DAY;
  assert.doesNotMatch(await c.say('', photo('Beloved', 'Jazz')), /might like/, 'nothing new left');
  assert.deepEqual(c.picks, [['Piranesi', 'Emma'], ['Emma']]);
});

test('an old suggestion has lapsed', async () => {
  const c = chat();
  await c.say('', photo('Dune', 'Sapiens'));
  c.at += 2 * DAY;
  await c.say('ok');
  assert.deepEqual(c.asked, []);
});

test('nothing suits, or the model fails: only that the books are in', async () => {
  for (const o of [{ free: [] }, { pick: () => null }, { pick: () => { throw new Error('down'); } }]) {
    const c = chat(o);
    const r = await c.say('', photo('Dune', 'Sapiens'));
    assert.match(r, /✓ Added/);
    assert.doesNotMatch(r, /might like/);
    assert.ok(!c.state().offer);
  }
});

test('a book they have by now is left out', async () => {
  const c = chat({ free: [PIRANESI] });
  c.shelf.push({ id: 'x', title: 'Piranesi', author: 'Susanna Clarke' });
  assert.doesNotMatch(await c.say('', photo('Dune', 'Sapiens')), /might like/);
});

test('a starred book comes first, without the model', async () => {
  const c = chat({ wishes: [{ id: 'w', title: 'Emma', author: 'Jane Austen' }] });
  assert.match(await c.say('', photo('Dune', 'Sapiens')), /You wanted to read Emma by Jane Austen, and Sam has it/);
  assert.equal(c.picks.length, 0);
});

test('covers wait for later', async () => {
  const c = chat({ covers: true });
  const r = await c.say('', photo('Dune', 'Sapiens'));
  assert.match(r, OFFER);
  assert.doesNotMatch(r, /find covers/);
  assert.equal(c.state().cover_ask.books.length, 2);
});

test('more photos right after: a yes still asks', async () => {
  const c = chat();
  await c.say('', photo('Dune', 'Sapiens'));
  await c.say('', photo('Ulysses', 'Dubliners'));
  await c.say('yes');
  assert.deepEqual(c.asked, ['p']);
});

test('after a whole shelf: mistakes can still be fixed, and then a yes asks', async () => {
  const c = chat();
  const spines = [{ shelf: true, unreadable_count: 0, books: ['Dune', 'Sapiens', 'Ulises'].map((title) => ({ title, author: '', confidence: 'high' })) }];
  assert.doesNotMatch(await c.say('', spines), /might like/);
  assert.match(await c.say('yes'), OFFER);
  await c.say('3 is Ulysses');
  assert.ok(c.shelf.some((b) => b.title === 'Ulysses'), 'the correction was read');
  assert.match(await c.say('yes'), /Asked Dana/);
  assert.deepEqual(c.asked, ['p']);
});

test('someone who was asked about the map hears about that first', async () => {
  const c = chat({ state: { map_offered: true, near_asked: false } });
  assert.doesNotMatch(await c.say('', photo('Dune', 'Sapiens')), /might like/);
});

test('the model gets their taste and the books, never whose they are, and only a strong match counts', async () => {
  let prompt;
  const ask = (candidates) => pickNext([{ title: 'Dune', author: 'Frank Herbert' }], [PIRANESI, EMMA], 'en',
    { shelf: [{ title: 'Dune', author: 'Frank Herbert' }, { title: 'Middlemarch', author: 'George Eliot' }], loved: [{ title: 'Persuasion', author: 'Jane Austen' }], wants: [{ title: 'Ulysses' }] },
    { llm: async (q) => { prompt = q.prompt; return { taste: 'x', candidates }; } });
  const got = await ask([{ n: 1, link: '', score: 8, why: 'odd' }, { n: 2, link: '', score: 9, why: 'witty (and warm).' }]);
  assert.deepEqual([got.book.book_id, got.why], ['e', 'witty and warm']);
  for (const x of ['Middlemarch by George Eliot', 'Persuasion by Jane Austen', 'Ulysses']) assert.ok(prompt.includes(x), x);
  assert.equal(prompt.split('Dune by Frank').length, 2, 'a new book is listed once');
  for (const x of ['Dana', 'Sam', 'Book club']) assert.ok(!prompt.includes(x), x);
  assert.equal(await ask([{ n: 2, link: '', score: 7, why: 'fine' }]), null);
  assert.equal(await ask([{ n: 9, link: '', score: 10, why: 'not on the list' }]), null);
});

test('their taste: their own books without hidden ones, and what they rated', async () => {
  const me = 'noa@example.com';
  Object.assign(tables, {
    books: [{ id: '1', title: 'Dune', author: 'Frank Herbert', owner_email: me }, { id: '2', title: 'Secret', owner_email: me, extra: { only_me: true } }, { id: '3', title: 'Emma', author: 'Jane Austen', owner_email: 'dana@example.com' }, { id: '4', title: 'Dull', owner_email: 'dana@example.com' }],
    libraries: [{ id: 'l', owner_email: me }], reviews: [],
    lending_history: [['3', 'Emma', 5], ['4', 'Dull', 1]].map(([book_id, book_title, book_rating]) => ({ id: `h${book_id}`, book_id, book_title, library_id: 'd', borrower_email: me, status: 'returned', returned_date: '2026-12-01', extra: { book_rating } })),
  });
  assert.deepEqual(await shelfDeps.tasteOf({ id: 'noa', email: me }), { shelf: [{ title: 'Dune', author: 'Frank Herbert' }], loved: [{ title: 'Emma', author: 'Jane Austen' }], disliked: [{ title: 'Dull', author: '' }] });
});

test('what can be suggested: not from strangers nearby, asked for before, had before, or from someone who never answers', async () => {
  const now = new Date().toISOString();
  const old = new Date(Date.now() - 30 * DAY).toISOString();
  const book = (id, owner_email) => ({ id, title: `Book ${id}`, status: 'available', owner_email, library_id: `l-${owner_email}`, created_date: now });
  const pair = (who, i) => ({ id: `c${i}`, status: 'accepted', requester_email: 'noa@example.com', recipient_email: who });
  Object.assign(tables, {
    users: ['noa', 'dana', 'ben'].map((n) => ({ id: n, email: `${n}@example.com`, full_name: n })),
    connections: ['dana@example.com', 'ben@example.com'].map(pair),
    libraries: ['dana@example.com', 'ben@example.com'].map((e) => ({ id: `l-${e}`, owner_email: e, owner_name: e.split('@')[0] })),
    books: [book('free', 'dana@example.com'), book('asked', 'dana@example.com'), book('had', 'dana@example.com'), { ...book('out', 'dana@example.com'), status: 'checked_out' }, book('silent', 'ben@example.com')],
    lending_requests: [{ id: 'r1', book_id: 'asked', requester_email: 'noa@example.com', owner_email: 'dana@example.com', status: 'rejected', created_date: old },
      { id: 'r2', book_id: 'other', requester_email: 'eve@example.com', owner_email: 'ben@example.com', status: 'pending', created_date: old }],
    lending_history: [{ id: 'h', book_id: 'had', borrower_email: 'noa@example.com' }],
  });
  assert.deepEqual((await shelfDeps.suggestable({ id: 'noa', email: 'noa@example.com' })).map((b) => b.book_id), ['free']);
  tables.lending_requests[1].created_date = now;
  assert.deepEqual((await shelfDeps.suggestable({ id: 'noa', email: 'noa@example.com' })).map((b) => b.book_id), ['free', 'silent']);
});
