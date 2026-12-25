import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { maybeAbout } from '../server/agent/about.js';
import { classifyMessage } from '../server/agent/interpret.js';
import { REPLIES } from '../server/agent/lang.js';

const BOOKS = [
  { title: 'Dune', author: 'Frank Herbert', status: 'checked_out', who: 'Sam', due: '2027-01-12' },
  { title: 'Emma', author: 'Jane Austen', status: 'available', who: 'A member', due: '' },
  { title: 'Diary', author: '', status: 'personal', who: 'A member', due: '' },
];

function chat(answers, { books = BOOKS, state = {} } = {}) {
  const searched = [];
  const asked = [];
  const deps = {
    loadState: async () => structuredClone(state),
    saveState: async (_u, s) => { state = s; },
    shelfUrl: () => 'https://shelf.is/shelf/dana',
    joinByCode: async () => ({}),
    availableBooks: async () => ({ total: 0, books: [], alone: true }),
    findBooks: async (_u, q) => { searched.push(q.title); return { mine: [], elsewhere: 0 }; },
    classify: async (text) => { asked.push(text); return { intent: 'other', topic: '', title: '', ...answers }; },
    interpret: async () => null,
    myBooks: async () => books,
    borrowedBooks: async () => [{ title: 'Ulysses', who: 'A member', due: '' }],
    loanHistory: async () => [
      { book_id: '3', title: 'Emma', who: 'Ann', date: '2026-12-01', role: 'borrower' },
      { book_id: '1', title: 'Dune: Book One', who: 'Sam', date: '2026-10-12', role: 'lender' },
      { book_id: '1', title: 'Dune: Book One', who: 'Ann', date: '2026-07-03', role: 'lender' },
      { book_id: '2', title: 'Momo', who: 'Sam', date: '2025-05-01', role: 'lender' },
    ],
    shelfTotals: async () => ({ books: 449, people: 10 }),
  };
  const say = async (text) => (await handleMessage({ user: { id: 'u1', email: 'dana@example.com' }, text }, deps)).replies[0];
  return { say, searched, asked, state: () => state };
}
const about = (topic, title = '') => ({ intent: 'question', topic, title });

test('counts their books, even right after a photo with skipped books', async () => {
  const c = chat(about('my_books'), { state: { recent_dupes: [{ title: 'Emma' }] } });
  assert.equal(await c.say('how many books do i, dana, list to lend on your site?'),
    '📚 You have 3 books on your shelf.\nFree to lend: 1. Lent out: 1.\nNot for lending: 1.');
});

test('answers while other books wait for a yes, and keeps them waiting', async () => {
  const pending = [{ guess: { title: 'Momo' }, match: { title: 'Momo' } }];
  const c = chat(about('my_books'), { state: { pending } });
  assert.match(await c.say('how many books do I have?'), /You have 3 books/);
  assert.deepEqual(c.state().pending, pending);
});

test('says who has their books, what they borrowed, and both for "on loan"', async () => {
  assert.equal(await chat(about('lent_out')).say('who has my books?'), '1 of your books is lent out:\n• Dune (Sam, due Jan 12)');
  assert.equal(await chat(about('borrowed')).say('what books am I borrowing'), "You're borrowing 1 book:\n• Ulysses (A member)");
  assert.match(await chat(about('loans')).say('Hi Dewey how many books do i have on loan?'), /lent out:\n• Dune .*\nYou're borrowing 1 book:/);
});

test('one book of theirs, instead of searching other shelves for it', async () => {
  const c = chat(about('my_book', 'Dune'));
  assert.match(await c.say('who has my copy of Dune?'), /Dune \(Sam/);
  assert.deepEqual(c.searched, []);
  assert.equal(await chat(about('my_book', 'Emma')).say('do I have Emma?'), 'Emma is on your shelf, and nobody is borrowing it.');
  assert.equal(await chat(about('my_book', 'Ulysses')).say('do I have Ulysses?'), "I don't see Ulysses on your shelf.");
});

test("how many books Shelf has, also when Dewey just asked for a title", async () => {
  const c = chat(about('shelf_total'), { state: { awaiting_title: true } });
  assert.equal(await c.say('how many books does shelf have?'), '📚 Shelf has 449 books so far, from 10 people.');
  assert.deepEqual(c.searched, []);
});

test('an empty shelf', async () => {
  assert.match(await chat(about('my_books'), { books: [] }).say('how many books do I have'), /no books on your shelf yet/);
});

test('if the model disagrees or fails, the message means what it did before', async () => {
  const c = chat({ intent: 'find_book', title: 'My Book' });
  await c.say('who has My Book of Birds');
  assert.deepEqual(c.searched, ['My Book of Birds']);
  const other = chat({}, { state: { recent_dupes: [{ title: 'Emma' }] } });
  const reply = await other.say('do you ship to Haifa');
  assert.match(reply, /didn't follow/);
  assert.doesNotMatch(reply, /skipped/);
});

test('in every language', async () => {
  const said = {
    he: 'כמה ספרים יש לי?', ar: 'كم كتابًا لدي؟', de: 'Wie viele Bücher habe ich?', es: '¿Cuántos libros tengo?',
    fr: 'Combien de livres ai-je ?', hi: 'मेरे पास कितनी किताबें हैं?', pt: 'Quantos livros eu tenho?', zh: '我有多少本书？',
  };
  for (const [lang, text] of Object.entries(said)) {
    assert.ok(maybeAbout(text), lang);
    const c = chat(about('my_books'));
    const reply = await c.say(text);
    assert.equal(reply.split('\n')[0].replace('ב-3', 'ב3'), REPLIES[lang]['📚 You have {count} books on your shelf.'].replace('{count}', '3'), lang);
    assert.deepEqual(c.asked, [text]);
  }
  for (const text of ['what can I borrow', 'invite', 'איזה ספרים אפשר לשאול']) assert.ok(!maybeAbout(text), text);
});

test("the model is only given the message, not anyone's books", async () => {
  let prompt = '';
  await classifyMessage('how many books do I have?', { llm: async (r) => { prompt = r.prompt; assert.ok(r.response_json_schema.properties.topic.enum.includes('my_books')); return {}; } });
  assert.match(prompt, /how many books do I have\?/);
});

test('counts past loans, for any time', async () => {
  const ask = (more) => chat({ ...about('lent_before'), ...more }).say('All good. I want to know how many books did I lend out this year');
  assert.equal(await ask({ since: '2026-01-01', to: '' }), "📚 You've lent out 1 book (since Jan 1, 2026):\n• Dune (Sam, Ann)");
  assert.equal(await ask({}), "📚 You've lent out 2 books:\n• Dune (Sam, Ann)\n• Momo (Sam)");
  assert.equal(await ask({ since: '2025-01-01', to: '2025-12-31' }), "📚 You've lent out 1 book (Jan 1, 2025 – Dec 31, 2025):\n• Momo (Sam)");
  assert.equal(await ask({ since: '2024-01-01', to: '2024-12-31' }), "I don't have any loans on record for that time.");
  assert.match(await ask({ topic: 'borrowed_before', since: 'nonsense' }), /You've borrowed 1 book:\n• Emma \(Ann\)/);
});
