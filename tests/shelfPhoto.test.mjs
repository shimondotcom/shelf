// A photo of a whole shelf: read from the spines, and added only after an answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { handleMessage } from '../server/agent/conversation.js';
import { readShelf, split } from '../server/agent/shelfPhoto.js';
import { join, pieces } from '../server/agent/spines.js';
import { learnRow } from '../server/agent/learn.js';
import { summarize } from '../server/shared/deweyReport.js';

const spine = (title, author = 'A. Writer', confidence = 'high') => ({ title, author, isbn: '', visible_text: title, language: 'eng', side: 'spine', looks: '', confidence, box: null });
const shelfOf = (books, more = {}) => ({ books, unreadable_count: 0, more: false, shelf: true, place: false, ...more });
const TITLES = ['Piranesi', 'Sapiens', 'Middlemarch', 'Emma', 'Dracula'];

function setup(...photos) {
  let state = {};
  const shelf = [], events = [], asked = [];
  const deps = {
    identify: async () => photos.shift(),
    lookup: async (qs) => qs.map((q) => ({ found: true, title: q.title, author: q.author, isbn13: `978-${q.title}`, matches: [] })),
    existingBooks: async () => [...shelf],
    addBooks: async (_u, books) => { const added = books.map((b) => ({ ...b, id: `b${shelf.length + books.indexOf(b)}` })); shelf.push(...added); return { added, failed: [] }; },
    fixBook: async (id, b) => { Object.assign(shelf.find((x) => x.id === id), b); },
    myBooks: async () => shelf.map((b) => ({ status: 'available', ...b })),
    waitingFor: async () => [],
    openRequests: async () => [],
    loadState: async () => state,
    saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    record: async (_u, e) => { events.push(e); },
    readShelf: async (text) => { asked.push(text); return { answer: 'other', numbers: [], fixes: [] }; },
    shelfUrl: () => '',
  };
  const user = { id: 'u1', email: 'dana@example.com' };
  return { deps, shelf, events, asked, state: () => state, titles: () => shelf.map((b) => b.title),
    photo: async () => (await handleMessage({ user, images: [{}] }, deps)).replies,
    say: async (text) => (await handleMessage({ user, text }, deps)).replies };
}

test('after a shelf of books is in, how to show them to friends, once', async () => {
  const c = setup(shelfOf(TITLES.slice(0, 4).map((t) => spine(t))));
  c.deps.friendInvite = async () => ({ message: '' });
  assert.doesNotMatch((await c.photo())[0], /invite/);
  assert.match((await c.say('yes'))[0], /^✓ Added 4 books[^]*Reply "invite" and I'll write a message you can forward\.$/);
  assert.equal(c.state().invite_nudged, true);
});

test('one numbered list, and nothing is added before a yes', async () => {
  const c = setup(shelfOf([...TITLES.slice(0, 4).map((t) => spine(t)), spine('Dracula', 'Bram Stoker', 'medium')], { unreadable_count: 2 }));
  const [list, ...others] = await c.photo();
  assert.equal(others.length, 0);
  assert.match(list, /^📚 I found 5 books on your shelf:\n\n1\. Piranesi, A\. Writer\n2\. Sapiens/);
  assert.match(list, /5\. Dracula, Bram Stoker \(\?\)\n\n\(\?\) means I'm not sure\.\nI couldn't read 2 more books/);
  assert.match(list, /you can still say yes and fix them afterwards: just tell me, in a text or a voice message/);
  assert.deepEqual(c.titles(), []);
  const [done] = await c.say('yes');
  assert.match(done, /^✓ Added 5 books: Piranesi, .* You have 5 books on your shelf\.\nIf you see any mistakes, tell me in a text or a voice message, like "5 is Dune" or "3 no", and I'll fix them\.$/);
  assert.deepEqual(c.titles(), TITLES);
  assert.ok(c.shelf.every((b) => b.added_via === 'agent_shelf'));
  assert.equal(c.state().shelf, null);
  assert.equal(c.state().last_added.books.length, 5); // "undo" works
  await c.say('yes'); // twice doesn't add them twice
  assert.equal(c.shelf.length, 5);
});

test('some are left out, by number', async () => {
  for (const [said, left] of [['3 no', [3]], ['2, 4', [2, 4]], ['all but 1 and 5', [1, 5]], ['leave out 2-4', [2, 3, 4]], ['yes, skip 2', [2]], ['only 1 and 2', [3, 4, 5]], ['3 לא', [3]], ['הכל חוץ מ-2', [2]]]) {
    const c = setup(shelfOf(TITLES.map((t) => spine(t))));
    await c.photo();
    await c.say(said);
    assert.deepEqual(c.titles(), TITLES.filter((_, i) => !left.includes(i + 1)), said);
  }
});

test('a correction is enough to add all the others', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  await c.photo();
  const [reply] = await c.say('5 is Dune');
  assert.match(reply, /^✓ Added 5 books: .*\nFixed: 5\. Dune\.$/);
  assert.deepEqual(c.titles(), ['Piranesi', 'Sapiens', 'Middlemarch', 'Emma', 'Dune']);
});

test('several changes fit in one answer, and he says what he fixed', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  await c.photo();
  const [reply] = await c.say('3 no, 5 is Dune');
  assert.deepEqual(c.titles(), ['Piranesi', 'Sapiens', 'Emma', 'Dune']);
  assert.match(reply, /Fixed: 5\. Dune\.\nLeft out: Middlemarch\./);
  const d = setup(shelfOf(TITLES.map((t) => spine(t))));
  d.deps.readShelf = async () => ({ answer: 'add', numbers: [], fixes: [{ n: 5, title: 'Dracula', author: 'Bram Stoker' }] });
  await d.photo();
  assert.match((await d.say('5 is by Stoker not Writer'))[0], /Fixed: 5\. Dracula, Bram Stoker\./);
  assert.equal(d.shelf.length, 5);
});

test('asked to wait with the others, he does', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  c.deps.readShelf = async () => ({ answer: 'fix', numbers: [], fixes: [{ n: 5, title: 'Dune', author: '' }] });
  await c.photo();
  assert.match((await c.say("number five is Dune, don't add the rest yet"))[0], /^Got it, I changed that:\n\n5\. Dune\n\nSay "yes"/);
  assert.equal(c.shelf.length, 0);
});

test('the numbers on the list still work once the books are added', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  await c.photo();
  await c.say('2 no');
  assert.deepEqual(await c.say('5 is Dune'), ['Fixed: 5. Dune.']);
  assert.deepEqual(c.titles(), ['Piranesi', 'Middlemarch', 'Emma', 'Dune']);
  c.deps.readShelf = async (_t, books, added) => { assert.ok(added); assert.deepEqual(books.map((b) => b.n), [1, 3, 4, 5]); return { answer: 'add', numbers: [], fixes: [{ n: 4, title: 'Emma', author: 'Jane Austen' }] }; };
  assert.deepEqual(await c.say('4 is by Austen'), ['Fixed: 4. Emma, Jane Austen.']);
  c.deps.doTask = async () => {};
  const [asks] = await c.say('3 no'); // number 3 on his list, though the second he added
  assert.match(asks, /Middlemarch/);
  assert.equal(c.shelf.length, 4); // not before a yes
  assert.equal(c.state().task.books?.[0]?.title || c.state().task.book?.title, 'Middlemarch');
});

test('yes first, and the mistakes afterwards in a voice message', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  const user = { id: 'u1', email: 'dana@example.com' };
  let heard = '';
  c.deps.transcribe = async () => heard;
  const speak = async (words) => { heard = words; return (await handleMessage({ user, audio: {} }, c.deps)).replies; };
  await c.photo();
  await speak('Yes.');
  assert.deepEqual(c.titles(), TITLES);
  const asked = [];
  c.deps.readShelf = async (text, _b, added) => {
    asked.push([text, added]);
    return /mistakes/.test(text) ? { answer: 'which', numbers: [], fixes: [] } : { answer: 'add', numbers: [], fixes: [{ n: 5, title: 'Dune', author: '' }, { n: 4, title: 'Persuasion', author: '' }] };
  };
  assert.match((await speak('There are some mistakes.'))[0], /^Which ones\? Tell me the number/);
  assert.deepEqual(await speak('5 is Dune. And the one after Middlemarch is Persuasion.'), ['Fixed: 5. Dune; 4. Persuasion.']);
  assert.deepEqual(c.titles(), ['Piranesi', 'Sapiens', 'Middlemarch', 'Persuasion', 'Dune']);
  assert.ok(asked.length === 2 && asked.every(([, added]) => added));
  await c.say('thanks'); // not about the list, so the model isn't asked
  assert.equal(asked.length, 2);
});

test('mistakes without saying which, before the yes, keep the list waiting', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  c.deps.readShelf = async () => ({ answer: 'which', numbers: [], fixes: [] });
  await c.photo();
  assert.match((await c.say('some of these are wrong'))[0], /^Which ones\?/);
  assert.equal(c.shelf.length, 0);
  await c.say('yes');
  assert.equal(c.shelf.length, 5);
});

test('an author misread by a letter is still that book', async () => {
  const c = setup(shelfOf([spine('3000 Years of Love', 'Love'), spine('Emma', 'Somebody Else')]));
  c.deps.lookup = async (qs) => qs.map((q) => ({ found: true, title: q.title, author: /Years/.test(q.title) ? 'David Loye' : 'Jane Austen', isbn13: q.title, matches: [] }));
  const [list] = await c.photo();
  assert.match(list, /1\. 3000 Years of Love, David Loye\n2\. Emma, Somebody Else/);
});

test('"no" adds nothing', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  await c.photo();
  assert.deepEqual(await c.say('no'), ["OK, I haven't added any of them."]);
  await c.say('yes');
  assert.equal(c.shelf.length, 0);
});

test('photos of several shelves make one list, without the books they share', async () => {
  const c = setup(shelfOf(TITLES.slice(0, 3).map((t) => spine(t))), shelfOf([spine('Middlemarch'), spine('Emma'), spine('Dracula')]));
  await c.photo();
  const [second] = await c.photo();
  assert.match(second, /I found 2 books on your shelf:\n\n4\. Emma, A\. Writer\n5\. Dracula/);
  assert.match(second, /With your other photos, that makes 5\./);
  await c.say('4 no');
  assert.deepEqual(c.titles(), ['Piranesi', 'Sapiens', 'Middlemarch', 'Dracula']);
});

test('what they already have is left out, and volumes of a set are kept apart', async () => {
  const c = setup(shelfOf([spine('Piranesi'), spine('Mishnah Berurah, volume 1'), spine('Mishnah Berurah, volume 2')]));
  c.shelf.push({ id: 'x', title: 'Piranesi', author: 'A. Writer' });
  c.deps.lookup = async (qs) => qs.map((q) => ({ found: true, title: q.title, author: q.author, isbn13: 'one', matches: [] }));
  const [list] = await c.photo();
  assert.match(list, /I found 2 books/);
  assert.match(list, /Skipped 1 already on your shelf/);
});

test('sentences go to the model, and anything else is not an answer', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  c.deps.readShelf = async (text, books) => { assert.equal(books.length, 5); return /vampire/.test(text) ? { answer: 'add', numbers: [5], fixes: [] } : { answer: 'other', numbers: [], fixes: [] }; };
  await c.photo();
  await c.say('how do I lend one of them?');
  assert.equal(c.shelf.length, 0);
  assert.equal(c.state().shelf.books.length, 5); // still waiting
  await c.say('ok'); // about that, not about the list
  assert.equal(c.shelf.length, 0);
  await c.say('yes');
  assert.equal(c.shelf.length, 5);
  const d = setup(shelfOf(TITLES.map((t) => spine(t))));
  d.deps.readShelf = c.deps.readShelf;
  await d.photo();
  await d.say('everything apart from the vampire one please');
  assert.deepEqual(d.titles(), TITLES.slice(0, 4));
});

test('a yes to something Dewey asked later is not about the shelf', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t))));
  await c.photo();
  await c.deps.saveState(null, { ...c.state(), offer: { kind: 'borrow', options: [{ book_id: 'z', title: 'Dune', owner: 'Sam' }] } });
  c.deps.requestBorrow = async () => {};
  c.deps.findBooks = async () => ({ mine: [], elsewhere: 0 });
  await c.say('yes');
  assert.equal(c.shelf.length, 0);
});

test('reads answers, not titles that start with a number', () => {
  assert.deepEqual(readShelf('3', 5), { out: [3] });
  assert.deepEqual(readShelf('no, 3 is Dune', 5), { fixes: [{ n: 3, title: 'Dune', author: '' }], out: [] });
  for (const odd of ['5 is by Loye not Love', '5 is wrong', '5 זה לא נכון']) assert.equal(readShelf(odd, 5), null, odd); // no title in it
  assert.deepEqual(readShelf('add 1 and 2', 5), { only: [1, 2] });
  assert.equal(readShelf('12 rules for life', 20), null);
  assert.equal(readShelf('1984', 20), null);
  assert.equal(readShelf('thanks', 20), null);
  for (const no of ['3 no', '3 nein', '3 non', '3 não', '3 لا', '3 नहीं', '3 不', '3 לא']) assert.deepEqual(readShelf(no, 5), { out: [3] }, no);
  for (const fix of ['5 is Dune', '5 ist Dune', '5 est Dune', '5 é Dune', '5 es Dune', '5 هو Dune', '5 זה Dune', '5 是Dune', '5 Dune है']) assert.equal(readShelf(fix, 5)?.fixes?.[0].n, 5, fix);
});

test('a long list is split between books, with the question last', () => {
  const lines = Array.from({ length: 60 }, (_, i) => `${i + 1}. A fairly long title of a book, Some Author`);
  const messages = split('Intro', lines, 'Question');
  assert.ok(messages.length > 1 && messages.every((m) => m.length <= 1500));
  assert.match(messages.at(-1), /Question$/);
  assert.equal(messages.join('\n').match(/^\d+\. /gm).length, 60);
});

test('a video gets a request for photos', async () => {
  const c = setup();
  const { replies } = await handleMessage({ user: { id: 'u1', email: 'a@b.c' }, video: true }, c.deps);
  assert.match(replies[0], /^I can't watch videos yet\. Send me photos/);
  assert.equal(c.events[0].kind, 'video');
});

test('the admin page counts what was read, added, corrected and left out', async () => {
  const c = setup(shelfOf(TITLES.map((t) => spine(t)), { unreadable_count: 3 }));
  await c.photo();
  await c.say('5 is Dune, 2 no');
  const rows = c.events.map((e) => learnRow({ email: 'dana@example.com' }, e));
  assert.deepEqual(summarize(rows).shelves, { photos: 1, read: 5, unread: 3, added: 4, fixed: 1, left: 1, videos: 0 });
});

test('a row is cut into overlapping pieces, and a book in both is counted once', () => {
  const cuts = pieces([{ box: [0, 0.1, 1, 0.5], count: 24, stack: false }, { box: [0, 0.5, 0.3, 1], count: 5, stack: true }]);
  assert.deepEqual(cuts.map((c) => c.row), [0, 0, 0, 1]);
  assert.ok(cuts[0].box[2] > cuts[1].box[0] && cuts[1].box[2] > cuts[2].box[0]);
  assert.equal(pieces([]).length, 3); // no idea where: the whole photo
  const b = (...t) => t.map((title) => ({ title }));
  assert.deepEqual(join(b('Dune', 'Emma'), b('Emma', 'Dracula')).map((x) => x.title), ['Dune', 'Emma', 'Dracula']);
  const by = (...t) => t.map((title) => ({ title, author: 'מאיר שלו' }));
  assert.equal(join(by('כימים אחדים'), by('ימים אחרים')).length, 1); // cut off or misread at the edge
  assert.equal(join(by('משנה ברורה, חלק א'), by('משנה ברורה, חלק ב')).length, 2);
  assert.deepEqual(join(b('Emma', 'Dune'), b('Dune Messiah')).map((x) => x.title), ['Emma', 'Dune', 'Dune Messiah']);
});

test('the photo reader hands a shelf over to the spine reader, and guesses count as unread', async () => {
  const { identifyBooks } = await import('../server/agent/vision.js');
  const data = await sharp({ create: { width: 1200, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const calls = [];
  const llm = async ({ prompt }) => {
    calls.push(prompt);
    if (!/piece of a photo/.test(prompt)) return { books: [], unreadable_count: 0, place: false, shelf: true, rows: [{ box: [0, 0, 1, 1], count: 6, stack: false }] };
    return { books: [{ title: 'Emma', author: 'Jane Austen', language: 'eng', confidence: 'high' }, { title: 'Perhaps', author: '', language: '', confidence: 'low' }], unreadable_count: 1 };
  };
  const r = await identifyBooks({ data, mediaType: 'image/jpeg' }, { llm, barcodes: async () => [] });
  assert.equal(calls.length, 2);
  assert.equal(r.shelf, true);
  assert.deepEqual(r.books.map((b) => b.title), ['Emma']);
  assert.equal(r.unreadable_count, 2);
});

test('overlapping photos: a repeat is left out even when it is read a little differently, and he says so', async () => {
  const c = setup(shelfOf([spine('Chaos and Nonlinear Psychology'), spine('Middlemarch')]), shelfOf([spine('Chaos and Nonlinar Psychology'), spine('Emma')]));
  c.deps.lookup = async (qs) => qs.map(() => ({ found: false }));
  await c.photo();
  assert.match((await c.photo())[0], /I found 1 book on your shelf:\n\n3\. Emma, A\. Writer\n\n1 book showed up twice, so I listed it once\./);
});

test('a photo sent after the first books were added skips those', async () => {
  const c = setup(shelfOf([spine('3000 Years of Love', 'Loye'), spine('Emma')]), shelfOf([spine('3000 Years of Love', 'Loye'), spine('Dracula')]));
  c.deps.lookup = async (qs) => qs.map((q) => (/Years/.test(q.title) ? { found: true, title: '3,000 Years of Love', author: 'David Loye', isbn13: '1', matches: [] } : { found: false }));
  await c.photo();
  await c.say('yes');
  assert.match((await c.photo())[0], /I found 1 book[^]*Dracula[^]*Skipped 1 already on your shelf/);
});

test('another volume of a set they have is not a repeat', async () => {
  for (const [first, second] of [['Mishnah Berurah, volume 1', 'Mishnah Berurah, volume 2'], ['משנה ברורה חלק א', 'משנה ברורה חלק ב'], ['Talmud: Berachot', 'Talmud: Shabbat']]) {
    const c = setup(shelfOf([spine(first)]), shelfOf([spine(first), spine(second)]));
    // One record for the whole set, as catalogues often have.
    c.deps.lookup = async (qs) => qs.map((q) => ({ found: true, title: q.title.split(/,| חלק/)[0], author: q.author, isbn13: 'one', matches: [] }));
    await c.photo();
    await c.say('yes');
    const [list] = await c.photo();
    assert.ok(list.includes(second) || /1\. Talmud/.test(list), list);
    assert.match(list, /I found 1 book/);
    await c.say('yes');
    assert.equal(c.shelf.length, 2, second);
  }
});
