import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { findCover, frontCover } = await import('../server/agent/covers.js');

// A tilted book on a brown table: a blue cover with a red corner at its top left.
const W = 1200, H = 1600;
const CORNERS = [[300, 250], [900, 330], [860, 1330], [240, 1200]];
const photo = () => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#7a4a20"/><polygon points="${CORNERS.join(' ')}" fill="#2040c0"/><polygon points="300,250 480,274 290,520" fill="#d02020"/></svg>`)).jpeg({ quality: 95 }).toBuffer();
const seen = (corners, more = {}) => ({ shows: 'front', person: false, blocked: false, corners, ...more });
const fractions = (q) => q.map(([x, y]) => [x / W, y / H]);
// What the close-up, 8% wider all around, should show.
const inside = 0.08 / 1.16;
const EXACT = [[inside, inside], [1 - inside, inside], [1 - inside, 1 - inside], [inside, 1 - inside]];
const model = (...answers) => { const llm = async () => { llm.calls++; return answers.shift(); }; llm.calls = 0; return llm; };

test('cuts out only the front cover, straight and the right way up', async () => {
  const jpeg = await frontCover(await photo(), { llm: model(seen(fractions(CORNERS)), seen(EXACT)) });
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  assert.ok(info.height === 800 && info.width > 400 && info.width < 560, `${info.width}x${info.height}`);
  const at = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  const blue = ([r, , b]) => b > 150 && r < 80;
  const red = ([r, , b]) => r > 150 && b < 80;
  const [w, h] = [info.width - 6, info.height - 6];
  assert.ok(red(at(6, 6)), 'top left');
  for (const [x, y] of [[w, 6], [w, h], [6, h], [w / 2 | 0, h], [w, h / 2 | 0]]) assert.ok(blue(at(x, y)), `${x},${y}: ${at(x, y)}`);
});

test('rough corners are put right by the closer look', async () => {
  const rough = CORNERS.map(([x, y], i) => [x + (i === 0 || i === 3 ? -25 : 25), y + (i < 2 ? -25 : 25)]);
  const llm = model(seen(fractions(rough)), seen(EXACT));
  assert.ok(await frontCover(await photo(), { llm }));
  assert.equal(llm.calls, 2);
});

test('no cover from a back, several books, a person, a hidden cover or odd corners', async () => {
  const jpeg = await photo();
  const good = fractions(CORNERS);
  for (const answer of [
    seen([], { shows: 'back' }), seen(good, { shows: 'several' }), seen(good, { shows: 'other' }), seen(good, { person: true }), seen(good, { blocked: true }),
    seen([]), seen([good[0], good[2], good[1], good[3]]), seen([[0.4, 0.4], [0.45, 0.4], [0.45, 0.45], [0.4, 0.45]]), null,
  ]) assert.equal(await frontCover(jpeg, { llm: model(answer) }), null, JSON.stringify(answer));
  assert.equal(await frontCover(jpeg, { llm: model(seen(good), seen([], { shows: 'other' })) }), null, 'the closer look disagrees');
});

test("another edition's cover needs the same title and author", async () => {
  const cover = (matches, book = { title: 'Dreams', author: 'Rabbi Ana Levi' }) => findCover({}, book, async () => [matches.length ? { found: true, ...matches[0], matches } : { found: false }]);
  assert.equal(await cover([{ title: 'Dreams', author: 'Bo Stone', cover_image: 'https://x/no.jpg' }]), '');
  assert.equal(await cover([{ title: 'Dreams', author: 'Bo Stone', cover_image: 'https://x/no.jpg' }, { title: 'Dreams: a guide', author: 'Levi, Ana', cover_image: 'https://x/yes.jpg' }]), 'https://x/yes.jpg');
  assert.equal(await cover([{ title: 'Dreams', author: 'Ana Levi', cover_image: '' }]), '');
  assert.equal(await cover([{ title: 'Dreams', author: 'Ana Levi', cover_image: 'https://x/a.jpg' }], { title: 'Dreams', author: '' }), '', 'a title alone is not enough');
  assert.equal(await cover([]), '');
});

const { handleMessage } = await import('../server/agent/conversation.js');
const { handleReadingPhoto } = await import('../server/agent/reading.js');
const user = { id: 'u', email: 'd@x.com', lang: 'en' };
function dewey(books, shelf = []) {
  const asked = [], added = [], set = [];
  const deps = {
    identify: async () => ({ books: books.map((b) => ({ confidence: 'high', author: 'Ana Levi', ...b })), unreadable_count: 0, image: { data: 'photo' } }),
    lookup: async (qs) => qs.map(() => ({ found: false })),
    addBooks: async (_u, b) => { added.push(...b); return { added: b, failed: [] }; },
    existingBooks: async () => shelf,
    loadState: async () => ({ lang: 'en' }),
    saveState: async () => {},
    shelfUrl: () => '',
    coverFor: async (_u, book, image) => { asked.push([book.title, image?.data || null]); return image ? 'https://x/crop.jpg' : ''; },
    setCover: async (...a) => set.push(a),
  };
  return { deps, asked, added, set, send: () => handleMessage({ user, images: [{ data: 'x' }] }, deps) };
}

test('a book added from its own photo gets a cover; a photo of several is never cut up', async () => {
  const one = dewey([{ title: 'Dreams' }]);
  await one.send();
  assert.deepEqual([one.asked, one.added[0].cover_image], [[['Dreams', 'photo']], 'https://x/crop.jpg']);
  const two = dewey([{ title: 'Dreams' }, { title: 'Walden' }]);
  await two.send();
  assert.deepEqual([two.asked, two.added.map((b) => b.cover_image)], [[['Dreams', null], ['Walden', null]], [undefined, undefined]]);
});

test('a photo of a book on the shelf gives it a cover only when it has none', async () => {
  const bare = dewey([{ title: 'Dreams' }], [{ id: 'b1', title: 'Dreams', author: 'Ana Levi', cover_image: '' }]);
  assert.match((await bare.send()).replies[0], /^✓ Dreams was on your shelf without a cover, and I've added the cover now\./);
  assert.deepEqual(bare.set, [['b1', 'https://x/crop.jpg']]);
  const fine = dewey([{ title: 'Dreams' }], [{ id: 'b1', title: 'Dreams', author: 'Ana Levi', cover_image: 'https://x/real.jpg' }]);
  await fine.send();
  assert.deepEqual([fine.asked, fine.set], [[], []]);
});

test("the photo of a book they're reading is its cover, unless it already has one", async () => {
  for (const [cover_image, expected] of [['', 'https://x/crop.jpg'], ['https://x/real.jpg', undefined]]) {
    const { deps, asked } = dewey([]);
    let saved;
    const item = { id: 'r1', book_id: '', title: 'Dreams', author: 'Ana Levi', page: 20, pages: 177, percent: 11, cover_image };
    Object.assign(deps, { reading: async () => ({ reading: [item], streak: 1 }), saveReading: async (_u, ask) => { saved = ask; return { item, gained: 0 }; } });
    await handleReadingPhoto(user, { page: 20 }, { title: 'Dreams', author: 'Ana Levi' }, null, deps, {}, null, { data: 'photo' });
    assert.equal(asked.length, cover_image ? 0 : 1);
    assert.equal(saved.cover_image || undefined, expected || cover_image || undefined);
  }
});

// --- Asking for the covers no catalogue has (coverAsk.js) ---

const { addCover } = await import('../server/agent/coverAsk.js');
const { isBlankCover, looksBlank } = await import('../server/shared/blankCover.js');

// Dewey with a shelf that remembers, for several messages in a row.
function asking({ found = {}, cut = 'https://x/cut.jpg', shelf = [], cover_ask = null } = {}) {
  let state = { lang: 'en', cover_ask };
  let photo = [];
  let clock = new Date('2026-12-28T10:00:00Z');
  const set = [], cuts = [];
  const deps = {
    now: () => clock,
    identify: async () => ({ books: photo.map((b) => ({ confidence: 'high', author: '', ...b })), unreadable_count: 0, image: { data: 'full' } }),
    lookup: async (qs) => qs.map((q) => (found[q.title] ? { found: true, title: q.title, matches: [], ...found[q.title] } : { found: false })),
    addBooks: async (_u, books) => { const added = books.map((b) => ({ ...b, id: `b${shelf.length + 1}`, x: shelf.push({ id: `b${shelf.length + 1}`, title: b.title, author: b.author || '', cover_image: b.cover_image || '' }) })); return { added, failed: [] }; },
    existingBooks: async () => shelf,
    loadState: async () => state,
    saveState: async (_u, s) => { state = structuredClone(s); },
    shelfUrl: () => '',
    coverFor: async () => '',
    photoCover: async (_u, image) => { cuts.push(image.data); return cut; },
    setCover: async (id, url) => { set.push([id, url]); shelf.find((b) => b.id === id).cover_image = url; },
    blankCover: async (url) => url === 'https://x/blank.jpg',
  };
  return {
    deps, set, cuts, shelf, state: () => state, later: (hours) => { clock = new Date(+clock + hours * 3600000); },
    photo: async (books, text = '') => { photo = books; return (await handleMessage({ user, text, images: [{ data: 'x' }] }, deps)).replies; },
    say: async (text) => (await handleMessage({ user, text }, deps)).replies,
  };
}
const book = (title, author) => ({ title, author });
const CHOSSON = book('The Chosson & Kallah Handbook', 'Aaron Goldschmidt');
const WALDEN = book('Walden', 'Henry Thoreau');

test('a book without a cover: he asks once, in the same message, and the photo becomes its cover', async () => {
  const d = asking({ found: { [CHOSSON.title]: { author: CHOSSON.author, cover_image: 'https://x/blank.jpg' }, Walden: { author: 'Henry Thoreau', cover_image: 'https://x/real.jpg' } } });
  const [first, ...more] = await d.photo([CHOSSON, WALDEN]);
  assert.equal(more.length, 0);
  assert.match(first, /✓ Added 2 books/);
  assert.match(first, /I couldn't find a cover for The Chosson & Kallah Handbook\. Send me a photo of the front and I'll add it\.$/);
  // Read a little differently from the cover, it's still that book and not a new one.
  assert.deepEqual(await d.photo([book('Chosson and Kallah Handbook', 'A. Goldschmidt')]), ["✓ The Chosson & Kallah Handbook was on your shelf without a cover, and I've added the cover now."]);
  assert.deepEqual([d.set, d.cuts, d.shelf.length, d.state().cover_ask], [[['b1', 'https://x/cut.jpg']], ['full'], 2, null]);
});

test('several without covers are one request, answered one photo at a time', async () => {
  const d = asking();
  const [ask] = await d.photo([CHOSSON, WALDEN]);
  assert.match(ask, /I couldn't find covers for The Chosson & Kallah Handbook, Walden\. Send me a photo of each front, one book at a time/);
  assert.deepEqual(await d.photo([WALDEN]), ["✓ Walden was on your shelf without a cover, and I've added the cover now. Still without one: The Chosson & Kallah Handbook."]);
  d.later(48);
  assert.deepEqual(await d.photo([CHOSSON]), ["✓ The Chosson & Kallah Handbook was on your shelf without a cover, and I've added the cover now."]);
});

test('another book is added as usual, and a cover that has one is left alone', async () => {
  const d = asking({ found: { Walden: { author: 'Henry Thoreau', cover_image: 'https://x/real.jpg' } } });
  await d.photo([CHOSSON, book('Dreams', 'Ana Levi')]);
  assert.match((await d.photo([WALDEN]))[0], /^✓ Added Walden/);
  assert.deepEqual(d.set, []);
  d.shelf[0].cover_image = 'https://x/from-the-website.jpg';
  await d.photo([CHOSSON]);
  assert.deepEqual([d.set, d.shelf.length], [[], 3]);
});

test('right after he asked: a cover he cannot read, or one in other letters, is that book', async () => {
  for (const seen of [[], [book('ספר החתן והכלה', 'אהרן גולדשמידט')]]) {
    const d = asking();
    await d.photo([CHOSSON]);
    assert.match((await d.photo(seen))[0], /I've added the cover now/);
    assert.equal(d.shelf.length, 1);
    const late = asking();
    await late.photo([CHOSSON]);
    late.later(5);
    await late.photo(seen);
    assert.deepEqual(late.set, []);
  }
});

test('a photo he cannot cut gets one clear request, and a no ends it', async () => {
  const d = asking({ cut: '' });
  await d.photo([CHOSSON]);
  assert.match((await d.photo([CHOSSON]))[0], /^I couldn't cut the cover out of that photo\. Send me one of just the front of The Chosson & Kallah Handbook/);
  assert.deepEqual(await d.say('no'), ['No problem!']);
  assert.equal(d.state().cover_ask, null);
});

test('the cover of another volume of the set is not put on this one', async () => {
  const set = ['Berachot', 'Shabbat'].map((v) => ({ id: v, title: `Talmud: ${v}`, author: 'Steinsaltz', told: true }));
  const d = asking({ shelf: set.map((b) => ({ ...b, cover_image: '' })), cover_ask: { at: Date.parse('2026-12-28T09:00:00Z'), last: true, books: set } });
  await d.photo([book('Talmud: Shabbat', 'Steinsaltz')]);
  assert.deepEqual(d.set.map(([id]) => id), ['Shabbat']);
});

test('he does not ask on top of another question', async () => {
  const d = asking({ found: { Dreams: { author: 'Ana Levi' } } });
  const replies = await d.photo([CHOSSON, { ...book('Dreams', 'Ana Levi'), confidence: 'low' }]);
  assert.doesNotMatch(JSON.stringify(replies), /couldn't find a cover/);
  assert.match((await d.say('yes')).at(-1), /I couldn't find covers for The Chosson & Kallah Handbook, Dreams/);
});

test('the catalogue\'s "cover not available" picture is no cover', async () => {
  // Drawn after the real one: grey, a white square and a grey book in it.
  const blank = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="348" height="521"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#e8e8e8"/><stop offset=".7" stop-color="#d6d6d6"/><stop offset=".85" stop-color="#bababa"/><stop offset="1" stop-color="#a8a8a8"/></linearGradient></defs><rect width="348" height="521" fill="url(#g)"/><rect x="18" y="137" width="318" height="325" rx="14" fill="#fff"/><path d="M108 226 230 192 246 230V400L230 418 108 386Z" fill="#cacaca"/><path d="M68 35H286V58H68ZM58 78H298V100H58Z" fill="#c4c4c4"/></svg>`)).jpeg().toBuffer();
  assert.equal(await looksBlank(blank), true);
  const plain = await sharp({ create: { width: 300, height: 450, channels: 3, background: '#f4f4f4' } }).jpeg().toBuffer();
  assert.equal(await looksBlank(plain), false);
  assert.equal(await looksBlank(await photo()), false);
  const calls = [];
  const get = async (url) => { calls.push(url); if (url.endsWith('down.jpg')) throw new Error('down'); return new Response(blank); };
  const at = 'https://images.isbndb.com/covers/';
  assert.deepEqual([await isBlankCover(`${at}1.jpg`, get), await isBlankCover(`${at}1.jpg`, get), await isBlankCover(`${at}down.jpg`, get)], [true, true, false]);
  assert.deepEqual([await isBlankCover('https://x/1.jpg', get), await isBlankCover('', get)], [false, false]);
  assert.equal(calls.length, 2);
});

test('the website adds a cover only to your own book, and only when it has none', async () => {
  const books = { mine: { id: 'mine', owner_email: 'D@x.com' }, theirs: { id: 'theirs', owner_email: 'e@x.com' }, has: { id: 'has', owner_email: 'd@x.com', cover_image: 'https://x/real.jpg' } };
  const set = [];
  const add = (book_id, cut = 'https://x/cut.jpg') => addCover(user, { book_id, photo: 'p' }, { book: async (id) => books[id], photoCover: async () => cut, setCover: async (...a) => set.push(a) });
  assert.deepEqual(await add('mine'), { cover_image: 'https://x/cut.jpg' });
  assert.equal((await add('theirs')).status, 404);
  assert.equal((await add({ $ne: '' })).status, 404);
  assert.equal((await add('mine', '')).status, 422);
  assert.deepEqual(await add('has'), { cover_image: 'https://x/real.jpg' });
  assert.deepEqual(set, [['mine', 'https://x/cut.jpg']]);
});

test('a front he just got but could not cut out: he says so, instead of asking as if none was sent', async () => {
  const d = asking({ cut: '' });
  const [reply] = await d.photo([{ title: 'Quiet Hills', author: 'Ann Lee', side: 'front' }]);
  assert.match(reply.text || reply, /Added Quiet Hills[^]*couldn't cut the cover out of that photo/);
  assert.doesNotMatch(reply.text || reply, /couldn't find a cover/);
  const back = asking({ cut: '' });
  const [other] = await back.photo([{ title: 'Quiet Hills', author: 'Ann Lee', side: 'back' }]);
  assert.match(other.text || other, /couldn't find a cover for Quiet Hills/);
});

test('a front of a book on the shelf, while he waits for the title of an ISBN: both the cover and the ISBN go in', async () => {
  const front = { title: 'Quiet Hills', author: 'Ann Lee', side: 'front', box: [0.1, 0.05, 0.9, 0.8] };
  const run = async ({ url = 'https://x/crop.jpg', caption = '', meant = null, unreadable = 1 } = {}) => {
    const updated = [], set = [];
    let state = { lang: 'en', isbn_ask: { isbn: '9780306406157' }, cover_ask: { at: Date.now(), books: [{ id: 'b1', title: 'Quiet Hills', author: 'Ann Lee', told: true }] } };
    const shelf = [{ id: 'b1', title: 'Quiet Hills', author: 'Ann Lee', cover_image: '', isbn: '', needs_isbn: true, status: 'available', who: 'A member' }];
    const deps = {
      ...dewey([]).deps,
      identify: async () => ({ books: [{ confidence: 'high', isbn: '', ...front }], unreadable_count: unreadable, image: { data: 'photo' } }),
      existingBooks: async () => shelf, myBooks: async () => shelf, borrowedBooks: async () => [], openRequests: async () => [], waitingFor: async () => [],
      contacts: async () => [{ id: 'c1', name: 'Dana Levi' }], doTask: async () => ({}), classify: async () => meant,
      loadState: async () => state, saveState: async (_u, s) => { state = s; },
      updateBook: async (id, b) => updated.push([id, b.isbn13]), coverFor: async () => url, photoCover: async () => url, setCover: async (...a) => set.push(a),
    };
    const { replies } = await handleMessage({ user, text: caption, images: [{ data: 'x' }] }, deps);
    return { text: replies.map((r) => r.text || r).join('\n'), updated, set, state };
  };
  const r = await run();
  assert.deepEqual([r.updated, r.set], [[['b1', '9780306406157']], [['b1', 'https://x/crop.jpg']]]);
  assert.doesNotMatch(r.text, /Couldn't identify/);
  // When the cover can't be cut out, he says so.
  assert.match((await run({ url: '' })).text, /couldn't cut the cover out of that photo/);
  // Who it's lent to, written under the photo.
  const lent = await run({ caption: "Here is the book I'm lending Dana", meant: { intent: 'lend', person: 'Dana', title: '' } });
  assert.match(lent.text, /cover now\.[^]*Mark Quiet Hills as lent to Dana Levi/);
  assert.equal(lent.state.task.step, 'confirm');
});
