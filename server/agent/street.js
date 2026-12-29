// Street bookcases, in the chat. The page of a book sticker (src/pages/StickerPage.jsx) types a
// message with the sticker's code in it ("… #7K3M9QX"). From there he tells people the nearest
// bookcases, and hears "I took it" and "I left it". "Where's the nearest street bookcase?" works
// without a sticker too, and so does a location sent on its own (Shimon, December 2026), unless he
// had just asked for their neighborhood or town (near.js).
//
// A location shared for this isn't kept, unlike the one for near.js, and what they typed isn't
// recorded, because it can be a street.
//
// A new sticker, one that isn't in a book yet, can be put in one from a photo: the sticker and the
// book's barcode in one, or in two photos in a row (Shimon, December 2026). Then he asks where the
// book is. Admins with a pile of them have a faster way (src/components/admin/ActivateStickers.jsx).
//
// state.street: { code, title, ask, options, last, until, put, at }
//   ask: what he asked last. near: where they are. where: which bookcase they left the book at.
//        title: which book the new sticker is in
//   put: { code, at } the new sticker that waits for its book.   at: { id, at } the last bookcase
//
// deps.street:
//   find(code) -> { code, title } or null   all() -> bookcases
//   codesIn(images), isbnsIn(images)
//   put(user, code, { isbn, title, author, typed }) -> { status, title, added }, false as below
//   took(code), left(code, bookcaseId) -> false when the sticker has had enough for one day
import { bookcaseName, bookcasePlace, searchBookcases, sortBookcases } from '../../src/lib/bookcases.js';
import { say } from './lang.js';

const APP_URL = process.env.APP_URL || 'https://shelf.is';
const DAY = 24 * 60 * 60 * 1000;
const KEEP = 60 * DAY; // the time to read a book
const SHOWN = 3;
const FAR = 50000; // metres, as on the map's page
const PUT = 60 * 60 * 1000; // how long a new sticker waits for the photo of its book
const SAME_PLACE = 30 * 60 * 1000; // someone doing several books at one bookcase says where once

const CODE = /(?:#|shelf\.is\/b\/)([2-9BCDFGHJKMNPQRSTVWXYZ]{7})(?![\p{L}\p{N}])/iu;
export const readSticker = (text) => String(text || '').match(CODE)?.[1].toUpperCase() || null;

const TOOK = /^(?:ok[\s,!]+)?(?:i(?:['’]ve| have)? (?:took|taken)|i['’]?m taking|taking|took) (?:it|this one|the book|this book)(?: home)?[\s.!]*$|^(?:אני )?(?:לקחתי|לוקח(?:ת|ים)?)(?: אותו| את הספר| את זה)?(?: הביתה)?[\s.!]*$/iu;
const LEFT = /^(?:ok[\s,!]+)?(?:i(?:['’]ve| have)? (?:left|returned|put back)|i['’]?m (?:leaving|returning)|left|returned) (?:it|this one|the book|this book)(?: back)?(?:\s+(?:at|in|on|to)\s+(?:the )?(?<at>.+?))?[\s.!]*$|^(?:אני )?(?:השארתי|החזרתי|משאיר(?:ה|ים)?|מחזיר(?:ה|ים)?)(?: אותו| את הספר| את זה)?(?:\s+(?<he>ב\S.*?))?[\s.!]*$/iu;

export const waitingStreet = (state, now) => (state.street?.until > now ? state.street : null);

// -> { code } | { title } | { took } | { left, at } | { lat, lng } | { pick } | { place } | null
export function readStreet(said, street, { location = null, elsewhere = false } = {}) {
  const code = readSticker(said);
  if (code) return { code };
  if (!street) return null;
  const asked = street.last && street.ask;
  if (location) return asked ? location : null;
  const t = String(said || '').trim();
  if (street.code) {
    if (TOOK.test(t)) return { took: true };
    const left = t.match(LEFT);
    if (left) return { left: true, at: (left.groups.at || left.groups.he?.slice(1) || '').trim() };
  }
  if (!asked || elsewhere || !t) return null;
  // Everyone who scans the book reads it, so only what looks like a title.
  if (street.ask === 'title') return t.length <= 100 && t.split(/\s+/).length <= 12 && !/[?？؟]/.test(t) && /\p{L}/u.test(t) ? { title: t } : null;
  const n = t.match(/^(\d)[.!]?$/);
  if (n) return street.options?.[n[1] - 1] ? { pick: street.options[n[1] - 1] } : null;
  return street.ask === 'where' && t.length <= 60 && t.split(/\s+/).length <= 6 && !/[?？؟]/.test(t) && /\p{L}/u.test(t) ? { place: t } : null;
}

const mapUrl = () => `${APP_URL}/bookcases`;
const nameOf = (b, lang) => bookcaseName(b, lang) || say(lang, 'A street bookcase');
const lineOf = (b, lang) => [nameOf(b, lang), bookcasePlace(b, lang)].filter(Boolean).join(', ');
const farOf = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`);

const listOf = (rows, lang) => rows.map((b, i) => `${i + 1}. ${lineOf(b, lang)}${b.meters === undefined ? '' : ` (${farOf(b.meters)})`}`);

export async function handleStreet(user, answer, deps, state, now, { isNew = false } = {}) {
  const { lang } = user;
  const street = waitingStreet(state, now) || {};
  const done = (kind, text, next = {}) => ({
    kind, words: '[street bookcase]',
    state: { ...state, street: { ...street, ask: null, options: null, last: false, until: now + KEEP, ...next } },
    replies: [Array.isArray(text) ? text.filter((l) => l !== null).join('\n') : text],
  });

  const busy = () => say(lang, 'This book has had a busy day. Try again tomorrow.');

  if (answer.title) return street.put ? putInBook(user, street.put.code, { title: answer.title, typed: true }, deps, state, now) : done('street', noBook(lang));

  if (answer.code) {
    const sticker = await deps.street.find(answer.code);
    if (!sticker) return done('street', say(lang, "I don't know that sticker. Check the code printed under the QR code."));
    if (sticker.home) return done('street', say(lang, "That's somebody's own book. You can tell them you have it here: {url}", { url: mapUrl().replace(/bookcases$/, `b/${sticker.code}`) }), { code: null });
    const r = done('street', [
      isNew ? say(lang, "Hi, I'm Dewey, the librarian at Shelf 🤓 People here lend their books to friends, and pass on books from street bookcases.") : '',
      isNew ? '' : say(lang, 'Nice find! 📖'),
      '',
      say(lang, 'Did you take the book, or leave it at a bookcase? Write "I took it" or "I left it".'),
      '',
      say(lang, "You can also tell me a book you're looking for, or share your location to hear where the nearest street bookcases are."),
    ].filter((l, i, all) => l || (i && all[i - 1])), { code: sticker.code, title: sticker.title || '', ask: 'near', last: true });
    // A title on its own is then the book they want.
    r.state.awaiting_title = 'maybe';
    return r;
  }

  if (answer.took) {
    if (!await deps.street.took(street.code)) return done('street', busy());
    return done('street_took', say(lang, 'Enjoy the book! When you\'ve finished, leave it at any street bookcase and write "I left it".'));
  }

  const all = await deps.street.all();
  const leave = async (b) => {
    if (!await deps.street.left(street.code, b.id)) return done('street', busy());
    return done('street_left', say(lang, '✓ Saved: it\'s at {place} now. Thank you for passing it on!', { place: nameOf(b, lang) }), { code: null, title: '', at: { id: b.id, at: now } });
  };
  const askWhere = () => done('street', say(lang, 'Which bookcase? Share your location here, or type the street and the town.'), { ask: 'where', last: true });

  if (answer.pick) {
    const b = all.find((x) => x.id === answer.pick);
    return b ? leave(b) : askWhere();
  }
  if (answer.left && !answer.at) return askWhere();

  // Where they are, or the words for a place.
  const leaving = answer.left || (street.ask === 'where' && street.last);
  const near = answer.lat !== undefined;
  const words = answer.at || answer.place || '';
  const found = (near ? sortBookcases(all, answer, lang) : words ? searchBookcases(all, words) : []);
  if (!near && !words) return done('street', say(lang, "Share your location here and I'll tell you the nearest street bookcases. I don't keep it."), { ask: 'near', last: true });
  if (leaving) {
    if (!near && found.length === 1) return leave(found[0]);
    const some = found.slice(0, SHOWN);
    return some.length
      ? done('street', [say(lang, 'Which one? Reply with a number.'), ...listOf(some, lang)], { ask: 'where', last: true, options: some.map((b) => b.id) })
      : done('street', say(lang, "I couldn't find a bookcase there. Share your location, or type another street or town. The map has them all: {url}", { url: mapUrl() }), { ask: 'where', last: true });
  }
  const some = found.filter((b) => !near || b.meters <= FAR).slice(0, SHOWN);
  if (near && !some.length) return done('street_near', say(lang, 'There are no bookshelves near you on the map yet. Add the first one! {url}', { url: mapUrl() }));
  return some.length
    ? done('street_near', [say(lang, near ? '📍 The nearest street bookcases:' : '📍 Street bookcases there:'), ...listOf(some, lang), '', say(lang, 'All of them on a map: {url}', { url: mapUrl() })])
    : done('street_near', say(lang, "I couldn't find a bookcase there. Share your location, or type another street or town. The map has them all: {url}", { url: mapUrl() }), { ask: 'near', last: true });
}

const noBook = (lang) => say(lang, "I couldn't read which book that is. Send me a clear photo of the barcode on the back, or write the title.");

// The book in these photos, by its barcode if there is one.
// -> { book: { isbn } | { title, author } | null, many: there are several }
async function bookIn(images, deps) {
  const isbns = await deps.street.isbnsIn(images);
  if (isbns.length) return isbns.length === 1 ? { book: { isbn: isbns[0] } } : { book: null, many: true };
  const books = (await Promise.all(images.map((i) => deps.identify(i)))).flatMap((seen) => seen.books);
  const [b] = books;
  if (books.length > 1) return { book: null, many: true };
  return { book: b && (b.isbn || (b.title && b.confidence === 'high')) ? { isbn: b.isbn, title: b.title, author: b.author } : null };
}

// Photos with a sticker in them, or of the book for the sticker sent before. null: something else.
export async function handleStickerPhoto(user, images, deps, state, now) {
  const { lang } = user;
  const street = waitingStreet(state, now) || {};
  const before = street.put && now - street.put.at < PUT ? street.put.code : null;
  const codes = await deps.street.codesIn(images).catch((e) => { console.error('agent sticker', e.message); return []; });
  if (!codes.length && !before) return null;
  const out = (text, next = {}) => ({ kind: 'sticker', words: '[book sticker]', state: { ...state, street: { ...street, ask: null, options: null, last: false, until: now + KEEP, ...next } }, replies: [text] });
  const one = () => say(lang, 'One book at a time, please: one sticker and one barcode.');
  if (codes.length > 1) return out(one());

  const code = codes[0] || before;
  const sticker = await deps.street.find(code);
  if (!sticker) return out(say(lang, "I don't know that sticker. Check the code printed under the QR code."));
  const { book, many } = await bookIn(images, deps);
  // Without a sticker, several books are for their own shelf.
  if (many) return codes.length ? out(one()) : null;
  if (book) {
    // A cover read a little differently isn't another book, but another barcode is.
    if (sticker.title && !book.isbn) return handleStreet(user, { code }, deps, state, now);
    return putInBook(user, code, book, deps, state, now);
  }
  if (sticker.title) return handleStreet(user, { code }, deps, state, now);
  return out(codes.length ? say(lang, 'Got the sticker 👍 Now send me a photo of the barcode on the back of the book, or write its title.') : noBook(lang),
    { put: { code, at: now }, ask: 'title', last: true });
}

async function putInBook(user, code, book, deps, state, now) {
  const { lang } = user;
  const street = waitingStreet(state, now) || {};
  const out = (text, next = {}) => ({ kind: 'sticker', words: '[book sticker]', state: { ...state, street: { ...street, ask: null, options: null, last: false, until: now + KEEP, put: null, ...next } }, replies: [text] });
  const r = await deps.street.put(user, code, book);
  if (!r) return out(say(lang, 'This book has had a busy day. Try again tomorrow.'));
  const { status, title } = r;
  if (status === 'no_book') return out(noBook(lang), { put: { code, at: now }, ask: 'title', last: true });
  if (status === 'used') return out(say(lang, 'That sticker is already in "{title}". Take another one for this book.', { title }));
  if (status === 'same' || status === 'theirs') return handleStreet(user, { code }, deps, { ...state, street: { ...street, put: null } }, now);
  if (status === 'mine') {
    return out([say(lang, '✓ "{title}" has your sticker now. Whoever scans it sees that it\'s yours, and can ask to borrow it.', { title }), r.added && say(lang, 'I also put it on your shelf.')].filter(Boolean).join(' '));
  }
  const last = street.at && now - street.at.at < SAME_PLACE ? (await deps.street.all()).find((b) => b.id === street.at.id) : null;
  const next = { code, title, ask: 'where', last: true };
  if (last && await deps.street.left(code, last.id)) {
    return out(say(lang, '✓ "{title}" is on the sticker, at {place} like the last one. Somewhere else? Tell me where.', { title, place: nameOf(last, lang) }), { ...next, at: { id: last.id, at: now } });
  }
  return out(say(lang, '✓ "{title}" is on the sticker. Which bookcase is it at? Share your location here, or type the street and the town.', { title }), next);
}
