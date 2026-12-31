// What someone asks with a photo of a book comes before their shelf (server/agent/photoAsk.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { countryFor, searchPrices, soldLink } from '../server/agent/prices.js';

const DUNE = { title: 'Dune', author: 'Frank Herbert', confidence: 'high', side: 'front', box: [0, 0, 1, 1] };
const EMMA = { title: 'Emma', author: 'Jane Austen', confidence: 'high' };
const intentOf = (text) => (/worth|sell/i.test(text) ? 'book_price' : /where can i get/i.test(text) ? 'get_copy' : /any good/i.test(text) ? 'chat' : /my new/i.test(text) ? 'add_book' : 'other');

function setup({ books = [DUNE], shelf = [], state = {}, options = [], more = {} } = {}) {
  let kept = state;
  const asked = [];
  const deps = {
    now: () => new Date(deps.at),
    at: Date.parse('2026-12-31T10:00:00Z'),
    seen: books,
    identify: async () => ({ books: deps.seen, unreadable_count: 0 }),
    lookup: async (qs) => qs.map((q) => ({ found: true, title: q.title, author: q.author, isbn13: q.title === 'Dune' ? '9780441013593' : '9780141439587', cover_image: 'c' })),
    existingBooks: async () => shelf,
    addBooks: async (_u, some) => { const added = some.map((b) => ({ ...b, id: b.title })); shelf.push(...added); return { added, failed: [] }; },
    classify: async (text, ...rest) => { asked.push([text, rest[6]]); return { intent: intentOf(text), title: '', author: '', books: [] }; },
    prices: async (_u, some) => some.map((b) => (b.title === 'Dune' ? { low: 25, high: 40, currency: 'ILS', source: 'Simania' } : null)),
    newPrice: async () => 18,
    findBooks: async () => ({ mine: options, elsewhere: 0 }),
    addWish: async () => {},
    converse: async (text) => `About: ${text}`,
    loadState: async () => kept,
    saveState: async (_u, s) => { kept = s; },
    ...more,
  };
  const user = { id: 'u', email: 'd@x', phone_number: '+972541234567' };
  return { deps, shelf, asked, state: () => kept, send: (text, photo = false) => handleMessage({ user, text, images: photo ? [{ url: 'x' }] : [] }, deps).then((r) => r.replies.map((x) => x.text || x).join('\n--\n')) };
}
const USED = { photographed: true }; // has sent photos before

test('"what is it worth?" under a photo gets a price and adds nothing until they say it is theirs', async () => {
  const t = setup({ state: USED });
  const reply = await t.send("What's this worth?", true);
  assert.match(reply, /Dune: second-hand copies are listed for about ₪25–₪40 \(Simania\)\. New, it costs about \$18\./);
  assert.match(reply, /rough guide/);
  assert.match(reply, /Is this one yours\? Want it on your shelf\?$/);
  assert.doesNotMatch(reply, /ebay/);
  assert.equal(t.shelf.length, 0);
  assert.match(await t.send('yes'), /✓ Added Dune\./);
  assert.equal(t.shelf.length, 1);
  await t.send('yes'); // nothing left to add
  assert.equal(t.shelf.length, 1);
});

test('no is no, and "it\'s mine" still works later', async () => {
  const t = setup({ state: USED });
  await t.send("What's this worth?", true);
  assert.equal(await t.send('no'), 'No problem!');
  await t.send('yes');
  assert.equal(t.shelf.length, 0);
  assert.match(await t.send("it's mine"), /✓ Added Dune/);
});

test('several books: a price for each, and only the ones they name are added', async () => {
  const t = setup({ books: [DUNE, EMMA], state: USED });
  const reply = await t.send('What could I sell these for?', true);
  assert.match(reply, /1\. Dune: .*₪25.*\n2\. Emma: I couldn't find/);
  assert.match(reply, /Are these yours\?/);
  assert.match(await t.send('2'), /✓ Added Emma\./);
  assert.deepEqual(t.shelf.map((b) => b.title), ['Emma']);
});

test('the rest of an album has the same question', async () => {
  const t = setup({ state: USED });
  await t.send("What's this worth?", true);
  t.deps.seen = [EMMA];
  t.deps.at += 20000;
  assert.match(await t.send('', true), /Emma: I couldn't find[^]*Are these yours/);
  assert.equal(t.shelf.length, 0);
  await t.send('yes');
  assert.equal(t.shelf.length, 2);
  t.deps.at += 10 * 60000;
  t.deps.seen = [{ ...DUNE, title: 'Persuasion' }];
  assert.match(await t.send('', true), /✓ Added Persuasion/);
});

test('where to get a copy: someone they know first, then a shop', async () => {
  const has = setup({ state: USED, options: [{ book_id: 'b', title: 'Dune', author: 'Frank Herbert', owner: 'Dana', source: 'friend', status: 'available' }], more: { requestBorrow: async (_u, o) => { has.asked.push(o.book_id); } } });
  const reply = await has.send('Where can I get this?', true);
  assert.match(reply, /Dana has Dune\. Want me to ask to borrow it\?[^]*"it's mine"/);
  assert.doesNotMatch(reply, /amazon/);
  await has.send('yes'); // borrows it, and adds nothing
  assert.equal(has.shelf.length, 0);
  assert.ok(has.asked.includes('b'));
  const nobody = setup({ state: USED });
  assert.match(await nobody.send('Where can I get this?', true), /None of your friends[^]*buy a copy: https:\/\/www\.amazon\.com/);
});

test('any other question about it is answered too', async () => {
  const t = setup({ state: USED });
  assert.match(await t.send('Is this any good?', true), /About: Is this any good\?\n\(The book in my photo: Dune by Frank Herbert\)[^]*Is this one yours/);
  assert.equal(t.shelf.length, 0);
});

test('a book that is on their shelf already is not offered', async () => {
  const t = setup({ state: USED, shelf: [{ id: '1', title: 'Dune', author: 'Frank Herbert' }] });
  assert.doesNotMatch(await t.send("What's this worth?", true), /yours/);
});

test('words that are not a question, and no words, add the books as before', async () => {
  const t = setup({ state: USED });
  assert.match(await t.send('my new book', true), /✓ Added Dune/);
  const plain = setup({ state: USED });
  assert.match(await plain.send('', true), /✓ Added Dune/);
  assert.match(await plain.send('how much is it worth?'), /Dune: second-hand/);
  assert.deepEqual(plain.asked.at(-1)[1], ['Dune by Frank Herbert']);
});

test('a newcomer who sends one book without a word is asked what they want', async () => {
  const t = setup();
  assert.match(await t.send('', true), /That's Dune by Frank Herbert\. What would you like\?\n1\. Put it on my shelf\n2\./);
  assert.equal(t.shelf.length, 0);
  assert.match(await t.send('2'), /Tell me more about this book[^]*Is this one yours/);
  assert.match(await t.send('yes'), /✓ Added Dune/);
  const one = setup();
  await one.send('', true);
  assert.match(await one.send('1'), /✓ Added Dune/);
  const three = setup();
  await three.send('', true);
  assert.match(await three.send('3'), /₪25/);
});

test('but not with several books, or when he asked for a photo', async () => {
  const two = setup({ books: [DUNE, EMMA] });
  assert.match(await two.send('', true), /✓ Added 2 books/);
  const lend = setup({ state: { picked_lend: true, ways_shown: true } });
  assert.match(await lend.send('', true), /✓ Added Dune/);
});

test('too many books at once', async () => {
  const t = setup({ state: USED, more: { identify: async () => ({ books: [], unreadable_count: 0, shelf: true }) } });
  assert.match(await t.send("What's this worth?", true), /up to 10 books/);
});

test('a failed search says so and invents no price', async () => {
  const t = setup({ state: USED, more: { prices: async () => { throw new Error('down'); }, newPrice: async () => null } });
  const reply = await t.send("What's this worth?", true);
  assert.match(reply, /couldn't find a second-hand price/);
  assert.doesNotMatch(reply, /rough guide/);
});

test('prices are read strictly, and never from eBay or Amazon', async () => {
  let sent;
  const books = ['A', 'B', 'C', 'D', 'E'].map((title) => ({ title }));
  const r = await searchPrices(books, { country: 'IL' }, { llm: async (x) => { sent = x; return '1 | 25 | 40 | ILS | Simania\n2 | NONE\n3 | 5 | 9 | USD | eBay\n4 | 40 | 20 | USD | AbeBooks\n5. | 5 | 5 | XXQ | Shop'; } });
  assert.deepEqual(r, [{ low: 25, high: 40, currency: 'ILS', source: 'Simania' }, null, null, null, null]);
  assert.match(sent.prompt, /Israel/);
  assert.ok(sent.without.includes('ebay.com') && sent.without.includes('amazon.com'));
});

test('in America, a link to what copies sold for on eBay', () => {
  assert.equal(countryFor({ phone_number: '+12125550123' }), 'US');
  assert.equal(countryFor({ phone_number: '+12125550123', zone_guess: 'Asia/Jerusalem' }), 'IL');
  assert.equal(soldLink('US', { title: "Ender's Game: A Novel", author: 'Orson Scott Card' }), 'https://www.ebay.com/sch/i.html?_nkw=Ender%27s+Game+Orson+Scott+Card&LH_Sold=1&LH_Complete=1');
  assert.equal(soldLink('IL', { title: 'Dune' }), '');
});

test('"it\'s mine", as each language says to write it, adds the book', async () => {
  const { REPLIES } = await import('../server/agent/lang.js');
  const { readPhotoAsk } = await import('../server/agent/photoAsk.js');
  const { toEnglish } = await import('../server/agent/words.js');
  const at = Date.now();
  const state = { photo_ask: { books: [{ title: 'Dune' }], at, ask: 'mine', last: false } };
  for (const lang of Object.keys(REPLIES)) {
    for (const key of ['If it\'s your own copy, text "it\'s mine" and I\'ll put it on your shelf.', 'If they\'re your own copies, text "they\'re mine" and I\'ll put them on your shelf.']) {
      const word = REPLIES[lang][key].match(/["“](.+?)["”]/)[1];
      assert.ok(readPhotoAsk(toEnglish(word, lang)?.text || word, word, state, at)?.add, `${lang}: ${word}`);
    }
  }
});
