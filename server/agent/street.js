// Street bookcases, in the chat. The page of a book sticker (src/pages/StickerPage.jsx) types a
// message with the sticker's code in it ("… #7K3M9QX"). From there he tells people the nearest
// bookcases, and hears "I took it" and "I left it". "Where's the nearest street bookcase?" works
// without a sticker too.
//
// A location shared for this isn't kept, unlike the one for near.js, and what they typed isn't
// recorded, because it can be a street.
//
// state.street: { code, title, ask, options, last, until }
//   ask: what he asked last. near: where they are. where: which bookcase they left the book at
//
// deps.street:
//   find(code) -> { code, title } or null   all() -> bookcases
//   took(code), left(code, bookcaseId) -> false when the sticker has had enough for one day
import { bookcaseName, bookcasePlace, searchBookcases, sortBookcases } from '../../src/lib/bookcases.js';
import { say } from './lang.js';

const APP_URL = process.env.APP_URL || 'https://shelf.is';
const DAY = 24 * 60 * 60 * 1000;
const KEEP = 60 * DAY; // the time to read a book
const SHOWN = 3;

const CODE = /(?:#|shelf\.is\/b\/)([2-9BCDFGHJKMNPQRSTVWXYZ]{7})(?![\p{L}\p{N}])/iu;
export const readSticker = (text) => String(text || '').match(CODE)?.[1].toUpperCase() || null;

const TOOK = /^(?:ok[\s,!]+)?(?:i(?:['’]ve| have)? (?:took|taken)|i['’]?m taking|taking|took) (?:it|this one|the book|this book)(?: home)?[\s.!]*$|^(?:אני )?(?:לקחתי|לוקח(?:ת|ים)?)(?: אותו| את הספר| את זה)?(?: הביתה)?[\s.!]*$/iu;
const LEFT = /^(?:ok[\s,!]+)?(?:i(?:['’]ve| have)? (?:left|returned|put back)|i['’]?m (?:leaving|returning)|left|returned) (?:it|this one|the book|this book)(?: back)?(?:\s+(?:at|in|on|to)\s+(?:the )?(?<at>.+?))?[\s.!]*$|^(?:אני )?(?:השארתי|החזרתי|משאיר(?:ה|ים)?|מחזיר(?:ה|ים)?)(?: אותו| את הספר| את זה)?(?:\s+(?<he>ב\S.*?))?[\s.!]*$/iu;

export const waitingStreet = (state, now) => (state.street?.until > now ? state.street : null);

// -> { code } | { took } | { left, at } | { lat, lng } | { pick } | { place } | null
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
    return done('street_left', say(lang, '✓ Saved: it\'s at {place} now. Thank you for passing it on!', { place: nameOf(b, lang) }), { code: null, title: '' });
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
  const some = found.slice(0, SHOWN);
  return some.length
    ? done('street_near', [say(lang, near ? '📍 The nearest street bookcases:' : '📍 Street bookcases there:'), ...listOf(some, lang), '', say(lang, 'All of them on a map: {url}', { url: mapUrl() })])
    : done('street_near', say(lang, "I couldn't find a bookcase there. Share your location, or type another street or town. The map has them all: {url}", { url: mapUrl() }), { ask: 'near', last: true });
}
