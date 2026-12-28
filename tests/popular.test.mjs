// "What's the most popular book on Shelf?" (server/agent/popular.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countBorrowed } from '../functions/shared/popular.ts';
import { handleMessage } from '../server/agent/conversation.js';
import { searchBestsellers } from '../server/agent/popular.js';

const book = (id, title, author, more) => ({ id, title, author, owner_email: 'noa@example.com', ...more });
const lent = (book_id, who) => ({ book_id, borrower_email: `${who}@example.com` });

test('a book counts once two different people have borrowed it, without saying who', () => {
  const found = countBorrowed([
    lent('a', 'dana'), lent('a', 'Dana'), // one person twice
    lent('b', 'dana'), lent('b2', 'eve'), lent('b', 'sam'), // copies on two shelves
    lent('c', 'dana'), lent('c', 'eve'),
    lent('hidden', 'dana'), lent('hidden', 'eve'),
    lent('own', 'noa'), lent('own', 'eve'), // its owner doesn't count
    lent('gone', 'dana'), lent('gone', 'eve'),
  ], [
    book('a', 'Emma', 'Jane Austen'), book('b', 'Dune: Book One', 'Frank Herbert'), book('b2', 'Dune', 'F. Herbert', { owner_email: 'ann@example.com' }),
    book('c', 'Momo', 'Michael Ende'), book('hidden', 'Diary', 'X', { only_me: true }), book('own', 'Ulysses', 'James Joyce'),
  ]);
  assert.deepEqual(found, { loans: 12, books: [{ title: 'Dune: Book One', author: 'Frank Herbert', people: 3 }, { title: 'Momo', author: 'Michael Ende', people: 2 }] });
  assert.doesNotMatch(JSON.stringify(found), /example\.com/);
});

const WORLD = { source: 'New York Times, hardcover fiction', books: [{ title: 'First Book', author: 'Ann Lee' }, { title: 'Second Book', author: 'Bo Kim' }] };
function chat({ here = { loans: 13, books: [{ title: 'Dune: Book One', author: 'Frank Herbert', people: 2 }] }, world = WORLD } = {}) {
  let state = {};
  const wishes = [];
  const fail = (x) => { if (x instanceof Error) throw x; return x; };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = s; }, shelfUrl: () => '', joinByCode: async () => ({}), interpret: async () => null,
    myBooks: async () => [], findBooks: async () => ({ mine: [], elsewhere: 0 }), wishes: async () => wishes, addWish: async (_u, w) => { wishes.push(w.title); },
    classify: async () => ({ intent: 'popular', topic: '', title: '', author: '' }),
    mostBorrowed: async () => fail(here), bestsellers: async () => fail(world),
  };
  return { wishes, say: async (text) => (await handleMessage({ user: { id: 'u1', email: 'dana@example.com' }, text }, deps)).replies[0] };
}

test('names both, and a number looks out for a bestseller', async () => {
  const c = chat();
  assert.equal(await c.say("What's the most popular book on shelf"), [
    '📚 Borrowed most on Shelf:\n• Dune by Frank Herbert (borrowed by 2 people)\nShelf is still new: that is out of 13 loans so far.',
    '🌍 Bestsellers everywhere (New York Times, hardcover fiction):\n1. First Book by Ann Lee\n2. Second Book by Bo Kim',
    "Reply with a number and I'll tell you when someone you know has it."].join('\n\n'));
  await c.say('2');
  assert.deepEqual(c.wishes, ['Second Book']);
});

test('is honest when there is too little to rank, and works when one half fails', async () => {
  assert.match(await chat({ here: { loans: 3, books: [] } }).say('what are the most popular books on shelf?'), /^📚 Too few books .*\n\n🌍 Bestsellers/);
  const alone = await chat({ world: new Error('no search') }).say('what is the most borrowed book?');
  assert.match(alone, /Dune/);
  assert.doesNotMatch(alone, /🌍|number/);
  assert.match(await chat({ here: new Error('x') }).say('what is the most borrowed book?'), /^🌍/);
  assert.match(await chat({ here: new Error('x'), world: null }).say('what is the most borrowed book?'), /went wrong/);
});

test('the bestsellers name their list, and never come from Goodreads or Amazon', async () => {
  let asked;
  const search = (text) => searchBestsellers('en', new Date('2026-12-28'), { llm: async (q) => { asked = q; return text; } });
  assert.deepEqual(await search('SOURCE | New York Times\n1. First Book | Ann Lee\n2. **Second Book** | Bo Kim\n'), { source: 'New York Times', books: WORLD.books });
  assert.ok(asked.without.includes('goodreads.com') && asked.without.includes('amazon.com'));
  assert.equal(await search('SOURCE | Amazon Charts\nFirst Book | Ann Lee'), null);
  assert.equal(await search('NONE'), null);
  assert.equal(await search('First Book | Ann Lee'), null);
});
