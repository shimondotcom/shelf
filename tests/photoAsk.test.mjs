// What someone asks with a photo of a book comes before their shelf (server/agent/photoAsk.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanAuthor, handleMessage } from '../server/agent/conversation.js';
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
  assert.match(reply, /Do you want me to add it to your shelf\?$/);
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
  assert.match(reply, /add them to your shelf\?/);
  assert.match(await t.send('2'), /✓ Added Emma\./);
  assert.deepEqual(t.shelf.map((b) => b.title), ['Emma']);
});

test('the rest of an album has the same question', async () => {
  const t = setup({ state: USED });
  await t.send("What's this worth?", true);
  t.deps.seen = [EMMA];
  t.deps.at += 20000;
  assert.match(await t.send('', true), /Emma: I couldn't find[^]*add them to your shelf/);
  assert.equal(t.shelf.length, 0);
  await t.send('yes');
  assert.equal(t.shelf.length, 2);
  t.deps.at += 10 * 60000;
  t.deps.seen = [{ ...DUNE, title: 'Persuasion' }];
  assert.match(await t.send('', true), /✓ Added Persuasion/); // busy adding: two just now
});

test('where to get a copy: someone they know first, then a shop', async () => {
  const has = setup({ state: USED, options: [{ book_id: 'b', title: 'Dune', author: 'Frank Herbert', owner: 'Dana', source: 'friend', status: 'available' }], more: { requestBorrow: async (_u, o) => { has.asked.push(o.book_id); } } });
  const reply = await has.send('Where can I get this?', true);
  assert.match(reply, /Dana has Dune\. Want me to ask to borrow it\?$/);
  assert.doesNotMatch(reply, /amazon/);
  await has.send('yes'); // borrows it, and adds nothing
  assert.equal(has.shelf.length, 0);
  assert.ok(has.asked.includes('b'));
  const no = setup({ state: USED, options: [{ book_id: 'b', title: 'Dune', author: 'Frank Herbert', owner: 'Dana', source: 'friend', status: 'available' }] });
  await no.send('Where can I get this?', true);
  assert.match(await no.send('no'), /I won't ask\.\n\nDo you want me to add it to your shelf\?$/); // one question at a time
  await no.send('yes');
  assert.equal(no.shelf.length, 1);
  const nobody = setup({ state: USED });
  assert.match(await nobody.send('Where can I get this?', true), /None of your friends[^]*buy a copy: https:\/\/www\.amazon\.com/);
});

test('any other question about it is answered too', async () => {
  const t = setup({ state: USED });
  assert.match(await t.send('Is this any good?', true), /About: Is this any good\?\n\(The book in my photo: Dune by Frank Herbert\)[^]*Do you want me to add it/);
  assert.equal(t.shelf.length, 0);
});

test('a book that is on their shelf already is not offered', async () => {
  const t = setup({ state: USED, shelf: [{ id: '1', title: 'Dune', author: 'Frank Herbert' }] });
  assert.doesNotMatch(await t.send("What's this worth?", true), /Do you want me/);
});

test('words that are not a question add the book as before', async () => {
  const t = setup({ state: USED });
  assert.match(await t.send('my new book', true), /✓ Added Dune/);
  assert.match(await t.send('how much is it worth?'), /Dune: second-hand/);
  assert.deepEqual(t.asked.at(-1)[1], ['Dune by Frank Herbert']);
});

const ASK = 'Dune by Frank Herbert. Do you want me to add it to your shelf, or give you a summary?';
test('one book without a word: he asks what they want, whoever they are', async () => {
  for (const state of [{}, USED, { ...USED, ways_shown: true, picked_lend: true, cover_ask: { at: Date.parse('2026-12-31T09:00:00Z'), last: false, books: [{ id: 'x', title: 'Emma' }] } }]) {
    const t = setup({ state });
    assert.equal(await t.send('', true), ASK);
    assert.equal(t.shelf.length, 0);
    const about = await t.send('summary please');
    assert.match(about, /short summary of this book[^]*Dune by Frank Herbert\n\nDo you want me to add it to your shelf\?$/);
    assert.equal(t.shelf.length, 0);
    assert.match(await t.send('yes'), /✓ Added Dune/);
  }
});

test('the answers to it', async () => {
  const after = async (...words) => { const t = setup({ state: USED }); await t.send('', true); let reply; for (const w of words) reply = await t.send(w); return [t.shelf.length, reply]; };
  for (const w of ['yes', 'Add it', 'add it to my shelf please', 'just add it to my shelf', 'the first', '1', 'כן', 'תוסיף אותו למדף']) assert.equal((await after(w))[0], 1, w);
  for (const w of ['no', '2', 'Summary', 'give me a summary', "don't add it, just a summary", 'תקציר', 'tell me more']) assert.equal((await after(w))[0], 0, w);
  assert.match((await after('2'))[1], /short summary/);
  assert.match((await after("don't add it, just a summary"))[1], /short summary/);
  assert.equal((await after('no'))[1], 'No problem!');
  for (const w of ['both', 'add it and give me a summary']) { const [n, reply] = await after(w); assert.equal(n, 1, w); assert.match(reply, /✓ Added Dune[^]*short summary/); }
});

test('a title he is not sure of: he says so, and nothing is added before a clear yes', async () => {
  const doubt = { state: USED, books: [{ ...DUNE, confidence: 'medium' }] };
  const t = setup(doubt);
  assert.match(await t.send('', true), /^That looks like Dune by Frank Herbert \(if it's another book, tell me the right title\)\. Do you want me/);
  assert.match(await t.send("No, it's Emma"), /^Emma\. Do you want me to add it to your shelf, or/);
  assert.equal(t.shelf.length, 0);
  await t.send('yes');
  assert.deepEqual(t.shelf.map((b) => b.title), ['Emma']);
  const no = setup(doubt);
  await no.send('', true);
  assert.equal(await no.send('no'), "OK. What's the right title?");
  assert.match(await no.send('Emma'), /^Emma\. Do you want me/);
  assert.equal(no.shelf.length, 0);
});

test('one after another: a second book before an answer adds both, and the next is added at once', async () => {
  const t = setup({ state: USED });
  await t.send('', true);
  t.deps.at += 20000;
  t.deps.seen = [EMMA];
  assert.match(await t.send('', true), /✓ Added 2 books: Dune, Emma/);
  t.deps.at += 60000;
  t.deps.seen = [{ ...DUNE, title: 'Persuasion' }];
  assert.match(await t.send('', true), /✓ Added Persuasion/);
  t.deps.at += 20 * 60000; // later it's a new question
  t.deps.seen = [{ ...DUNE, title: 'Middlemarch' }];
  assert.match(await t.send('', true), /^Middlemarch by .* Do you want me/);
});

test('the back of the same book is not a second book, and one on their shelf is not asked about', async () => {
  const t = setup({ state: USED });
  await t.send('', true);
  assert.equal(await t.send('', true), ASK);
  assert.equal(t.shelf.length, 0);
  const has = setup({ state: USED, shelf: [{ id: '1', title: 'Dune', author: 'Frank Herbert' }] });
  assert.match(await has.send('', true), /Dune is already on your shelf/);
});

test('several books, or a photo he asked for, are added at once', async () => {
  const two = setup({ books: [DUNE, EMMA] });
  assert.match(await two.send('', true), /✓ Added 2 books/);
  const lend = setup({ state: USED });
  await lend.send('lend');
  assert.match(await lend.send('', true), /✓ Added Dune/);
  // Not sure, with nothing else in the photo: no "book 1 in the photo", and the question says what a yes does.
  const unsure = setup({ books: [{ ...DUNE, confidence: 'medium', looks: 'a blue hardcover' }], state: { ...USED, photos_asked: Date.parse('2026-12-31T09:00:00Z') }, more: { markPhoto: async () => 'marked.jpg' } });
  assert.match(await unsure.send('', true), /^That looks like Dune by Frank Herbert\. Should I add it to your shelf\?\nReply yes/);
});

test('authors a catalogue has in capitals', () => {
  const names = { 'RABBEINU BACHYA. IBN PAQUDA': 'Rabbeinu Bachya ibn Paquda', 'J.R.R. TOLKIEN': 'J.R.R. Tolkien', 'JRR TOLKIEN': 'JRR Tolkien', "FLANNERY O'CONNOR": "Flannery O'Connor", 'CORMAC MCCARTHY': 'Cormac McCarthy', 'J. K. Rowling': 'J. K. Rowling', 'Martin Luther King Jr.': 'Martin Luther King Jr.', 'George R. R. Martin': 'George R. R. Martin', 'עמוס עוז': 'עמוס עוז', DK: 'DK' };
  for (const [raw, name] of Object.entries(names)) assert.equal(cleanAuthor(raw), name);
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

test('"it\'s mine", "add it" and "summary" in each language', async () => {
  const { readPhotoAsk } = await import('../server/agent/photoAsk.js');
  const { toEnglish } = await import('../server/agent/words.js');
  const at = Date.now();
  const SAID = {
    he: ['הוא שלי', 'תוסיף אותו למדף', 'תקציר'], ar: ['إنه لي', 'أضفه إلى رفي', 'ملخص'], es: ['es mío', 'agrégalo a mi estante', 'un resumen por favor'], fr: ['il est à moi', 'ajoutez-le', 'un résumé'],
    de: ['gehört mir', 'ins Regal', 'eine Zusammenfassung bitte'], hi: ['यह मेरी है', 'इसे मेरी शेल्फ़ पर रखें', 'सारांश'], pt: ['é meu', 'coloque na minha estante', 'um resumo'], zh: ['这是我的', '放到我的书架上', '简介'],
  };
  for (const [lang, [mine, add, summary]] of Object.entries(SAID)) {
    const read = (word, ask) => readPhotoAsk(toEnglish(word, lang)?.text || word, word, { photo_ask: { books: [{ title: 'Dune' }], at, ask } }, at);
    assert.ok(read(mine, 'mine')?.add, `${lang}: ${mine}`);
    assert.ok(read(add, 'which')?.add, `${lang}: ${add}`);
    assert.equal(read(summary, 'which')?.want, 'about', `${lang}: ${summary}`);
  }
});
