// "Got books you'd lend?": what new people answer (server/agent/addBook.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { askingTitle, LEND_ASK } from '../server/agent/addBook.js';
import { classifyMessage } from '../server/agent/interpret.js';

const CATALOGUE = [
  { title: 'Dune', author: 'Frank Herbert' },
  { title: 'Piranesi', author: 'Susanna Clarke' },
  { title: 'Dreams', author: 'Jane Doe' }, { title: 'Dreams', author: 'Omer Levi' },
  { title: 'Shared', author: 'Rina Katz' },
];

function chat({ intents = {}, theirs = ['Shared'], lang = 'en', asked = true } = {}) {
  const shelf = [];
  const seen = [];
  const searched = [];
  const pictures = []; // sent with an answer
  let state = { lang, updated_at: '2026-12-20T10:00:00Z', ...(asked && askingTitle()) };
  const deps = {
    lookup: async (qs) => qs.map((q) => {
      const hits = CATALOGUE.filter((b) => b.title.toLowerCase() === q.title.toLowerCase());
      return hits.length ? { found: true, ...hits[0], matches: hits } : { found: false, matches: [] };
    }),
    addBooks: async (_u, books) => { shelf.push(...books); return { added: books, failed: [] }; },
    existingBooks: async () => [...shelf],
    findBooks: async (_u, q) => {
      searched.push(q.title);
      return { mine: theirs.includes(q.title) ? [{ book_id: 'b', title: q.title, author: '', owner: 'Dana', status: 'available' }] : [], elsewhere: 0 };
    },
    classify: async (text, ask) => { seen.push(ask); return { intent: 'other', title: '', ...intents[text] }; },
    loadState: async () => state, saveState: async (_u, s) => { state = s; },
  };
  const user = { id: 'u', email: 'noa@example.com' };
  const say = async (text, extra) => {
    const [r] = (await handleMessage({ user, text, ...extra }, deps)).replies;
    if (r?.image) pictures.push(r.image);
    return r?.text ?? r;
  };
  return { shelf, seen, searched, pictures, deps, state: () => state, say };
}

test('a title on its own is added, once, with one tip', async () => {
  const c = chat();
  assert.match(await c.say('Dune'), /^✓ Added Dune\.[^]*You have 1 book on your shelf\.\n\nGot more\? Send me one photo: up to 10 covers or backs, or a whole shelf by its spines\.$/);
  assert.equal(c.shelf[0].author, 'Frank Herbert');
  assert.equal(c.seen[0], LEND_ASK);
  // The next title counts too, without the tip again.
  const second = await c.say('Piranesi');
  assert.match(second, /^✓ Added Piranesi\./);
  assert.doesNotMatch(second, /Got more/);
  assert.equal(await c.say('dune'), 'Dune is already on your shelf.');
  assert.equal(c.shelf.length, 2);
});

test('the first message that asks for a photo brings the picture of the three ways, once', async () => {
  const books = { intent: 'add_book', books: [{ title: 'Piranesi', author: '' }, { title: 'Dune', author: '' }] };
  const c = chat({ intents: { 'add Piranesi and Dune': books } });
  await c.say('thanks!');
  assert.deepEqual(c.pictures, []);
  await c.say('Dune');
  assert.deepEqual(c.pictures, ['https://shelf.is/dewey/photo-ways.jpg']);
  await c.say('Piranesi');
  assert.match(await c.say('add Piranesi and Dune'), /a photo of the books is easiest/);
  assert.equal(c.pictures.length, 1, 'the same picture never comes twice by itself');
  await c.say('lend');
  assert.equal(c.pictures.length, 2, 'unless they ask');

  const list = chat({ intents: { 'add Piranesi and Dune': books } });
  await list.say('add Piranesi and Dune');
  assert.equal(list.pictures.length, 1, 'also for someone who starts with a list');
  const asked = chat();
  await asked.say('lend');
  await asked.say('Dune');
  assert.equal(asked.pictures.length, 1, 'they had it from "lend"');

  const v = chat();
  v.deps.transcribe = async () => 'Dune';
  const { replies } = await handleMessage({ user: { id: 'u', email: 'noa@example.com' }, text: '', audio: { data: 'x' } }, v.deps);
  assert.equal(replies.length, 1, 'one message, also after a voice note');
  assert.match(replies[0].text, /^\(Heard: "Dune"\)\n\n✓ Added Dune/);
});

test('while they wait for a book, he asks for one of theirs, once, and only people with none', async () => {
  for (const [source, ask] of [['group', /While you wait, got any books you'd lend the group\? Send me one photo of a few of them\.$/], ['friend', /While you wait, got any books you'd lend\? Send me one photo of a few of them\.$/]]) {
    const c = chat({ asked: false });
    const asked = [];
    c.deps.requestBorrow = async (_u, o) => { asked.push(o.title); };
    c.deps.findBooks = async (_u, q) => ({ mine: q.title === 'Shared' ? [{ book_id: 'b', title: 'Shared', author: '', owner: 'Dana', source, status: 'available' }] : [], elsewhere: 0 });
    const borrow = async () => { await c.say('who has Shared?'); return c.say('yes'); };
    assert.match(await borrow(), ask);
    assert.doesNotMatch(await borrow(), /While you wait/); // never twice
    c.state().asked_waiting = null;
    await borrow();
    assert.match(await c.say('Dune'), /^✓ Added Dune\./); // the title they text back
    c.state().asked_waiting = null;
    assert.doesNotMatch(await borrow(), /While you wait/); // they have one now
    assert.equal(asked.length, 4);
  }
});

test('works when the model fails, and in a sentence with several books', async () => {
  const c = chat();
  c.deps.classify = async () => { throw new Error('down'); };
  assert.match(await c.say('Dune by Frank Herbert'), /^✓ Added Dune\./);
  const d = chat({ intents: { "I'd lend Dune and Piranesi": { intent: 'add_book', books: [{ title: 'Dune', author: '' }, { title: 'Piranesi', author: '' }] } } });
  assert.match(await d.say("I'd lend Dune and Piranesi"), /^✓ Added Dune, Piranesi\./);
});

test('asks first when it could be another book, one to borrow, or no catalogue has it', async () => {
  const c = chat({ intents: { 'add Shared': { intent: 'add_book', books: [{ title: 'Shared', author: '' }] } } });
  assert.match(await c.say('Dreams'), /^That looks like Dreams by Jane Doe\. Should I add it to your shelf\?\nReply yes to add it/);
  assert.equal(c.shelf.length, 0);
  assert.match(await c.say('yes'), /^✓ Added Dreams\.[^]*Got more\?/);
  assert.match(await c.say('Shared'), /^📚 Dana has Shared\. Want me to ask to borrow it\?\n\nIf you have your own copy to lend, send me a photo of it\.$/);
  await c.say('no');
  assert.equal(c.shelf.length, 1);
  assert.match(await c.say('add Shared'), /^✓ Added Shared\./);
  c.shelf.pop();
  c.state().lend_ask = { until: Date.now() + 1000 };
  assert.match(await c.say('My Family Cookbook'), /^That looks like My Family Cookbook\. Should I add it/);
  assert.match(await c.say('yes'), /^✓ Added My Family Cookbook\./);
  assert.equal(c.shelf[1].needs_isbn, true);
});

test('anything else is still read as what it is', async () => {
  const c = chat({ intents: { 'how does it work?': { intent: 'about_shelf' } } });
  c.deps.explain = async () => 'You lend each other books.';
  assert.equal(await c.say('how does it work?'), 'You lend each other books.');
  assert.match(await c.say('who has Shared?'), /Dana has Shared/);
  assert.equal(c.shelf.length, 0);
  const d = chat({ intents: { 'how does it work?': { intent: 'about_shelf' } } });
  d.deps.explain = c.deps.explain;
  await d.say('how does it work?');
  assert.match(await d.say('Dune'), /^✓ Added Dune\./); // his question was still open
  const e = chat();
  assert.equal(await e.say('no'), 'No problem!');
  await e.say('thanks');
  assert.equal(e.state().lend_ask, null);
  const f = chat();
  assert.equal(await f.say('thanks!'), '❤️');
  assert.match(await f.say('Dune'), /^✓ Added Dune\./);
});

test('"add Dune to my shelf" works any time, and without a title he says how', async () => {
  const c = chat({ asked: false, intents: { 'add Dune to my shelf': { intent: 'add_book', books: [{ title: 'Dune', author: '' }] }, 'i want to add my books': { intent: 'add_book', books: [] } } });
  const r = await c.say('add Dune to my shelf');
  assert.match(r, /^✓ Added Dune\./);
  assert.doesNotMatch(r, /Got more/);
  assert.match(await c.say('i want to add my books'), /^Send me a photo of your books/);
});

test('a title in another language keeps the language of the chat', async () => {
  const c = chat({ lang: 'he' });
  assert.match(await c.say('Dune'), /על המדף[^]*יש עוד\?/);
});

test('the model hears what he asked', async () => {
  let prompt = '';
  const llm = async (q) => { prompt = q.prompt; return {}; };
  await classifyMessage('Dune', { llm, asked: LEND_ASK });
  assert.match(prompt, /A title on its own, or several, is then "add_book"/);
  await classifyMessage('Dune', { llm, asked: 'What book are you reading?' });
  assert.match(prompt, /A title on its own is then the book they are reading/);
});

test('a long list loses nothing, and he says when there were too many', async () => {
  const titles = Array.from({ length: 28 }, (_, i) => `Volume ${String.fromCharCode(65 + i % 26)}${i}`);
  const list = (n) => ({ intent: 'add_book', books: titles.slice(0, n).map((title) => ({ title, author: '' })) });
  const c = chat({ intents: { 'my first fourteen books': list(14), 'all of my many books': list(28) } });
  await c.say('my first fourteen books');
  assert.equal(c.state().pending.length, 14);
  const d = chat({ intents: { 'all of my many books': list(28) } });
  assert.match(await d.say('all of my many books'), /I can take 15 titles at a time\. For the rest, from Volume P15 on, send me a photo of the books\./);
  assert.equal(d.state().pending.length, 15);
});

test('an answer with their own numbers and authors gets the right books', async () => {
  const c = chat();
  const guess = (title, match) => ({ guess: { title }, match: match || null, typed: true });
  c.state().pending = [guess('Emma'), guess('Selected Letters'), guess('Foundations'), guess('Dreams', { title: 'Dreams', author: 'Jane Doe' })];
  // Their 2 and 3 are our 3 and 4: they left out Selected Letters.
  c.deps.interpret = async () => ({ items: [
    { n: 1, action: 'add', title: '', author: '' },
    { n: 2, action: 'rename', title: 'Foundations', author: 'Ann Lee' },
    { n: 3, action: 'rename', title: 'Dreams', author: 'Rabbi Cohen' },
  ], rest: 'leave', second_copies: [] });
  const reply = await c.say('1. yes\n2. Foundations by Ann Lee\n3. Dreams by Rabbi Cohen');
  assert.deepEqual(c.shelf.map((b) => [b.title, b.author || '']), [['Emma', ''], ['Foundations', 'Ann Lee'], ['Dreams', 'Rabbi Cohen']]);
  assert.match(reply, /looks like Selected Letters\. Should I add it/);
});

test('a correction takes the edition by the author they named', async () => {
  const c = chat();
  c.state().pending = [{ guess: { title: 'Dreams' }, match: { title: 'Dreams', author: 'Jane Doe' } }];
  c.deps.interpret = async () => ({ items: [{ n: 1, action: 'rename', title: 'Dreams', author: 'Omer Levi' }], rest: 'leave', second_copies: [] });
  await c.say('no, it is Dreams by Omer Levi');
  assert.equal(c.shelf[0].author, 'Omer Levi');
  assert.ok(!c.shelf[0].needs_isbn);
});

test('someone who types a list hears once that a photo is easiest', async () => {
  const add = (...titles) => ({ intent: 'add_book', books: titles.map((title) => ({ title, author: '' })) });
  const c = chat({ intents: { 'add Dune and Dreams': add('Dune', 'Dreams'), 'add Piranesi and Dune': add('Piranesi', 'Dune'), 'add Piranesi please': add('Piranesi') } });
  const TIP = /Next time, a photo of the books is easiest: then I can check each one\./;
  const first = await c.say('add Dune and Dreams'); // Dreams is unclear, and the question stays last
  assert.match(first, /✓ Added Dune[^]*Next time, a photo[^]*Reply yes/);
  assert.doesNotMatch(first, /Got more/);
  await c.say('no');
  assert.doesNotMatch(await c.say('add Piranesi and Dune'), TIP);
  const d = chat({ intents: { 'add Piranesi and Dune': add('Piranesi', 'Dune'), 'add Piranesi please': add('Piranesi') } });
  assert.doesNotMatch(await d.say('add Piranesi please'), TIP);
  const e = chat({ intents: { 'add Piranesi and Dune': add('Piranesi', 'Dune') } });
  const both = await e.say('add Piranesi and Dune');
  assert.match(both, TIP);
  assert.doesNotMatch(both, /Got more/);
});

test('he asks for a photo and never suggests typing a title', async () => {
  const { HE } = await import('../server/agent/he.js');
  for (const k of Object.keys(HE)) assert.doesNotMatch(k, /(lend|add)[^.?]*\? (Just )?[Tt]ext me (its|the) title|title of one book|"add" and the title/);
  let prompt = '';
  globalThis.Deno ??= { env: { get: (k) => process.env[k] } };
  const { explain } = await import('../server/agent/explain.js');
  await explain('How do I share books?', 'en', { llm: async (q) => { prompt = q.prompt; return {}; } });
  assert.match(prompt, /the answer is always a photo/);
  assert.doesNotMatch(prompt, /add Dune to my shelf/);
});
