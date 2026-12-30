// Books he added that have no cover anywhere: he asks for a photo of the front, cuts the cover out
// of it and puts it on the book (Shimon, December 2026). Asked once per book, as a line in the
// message that says they were added. Books that got no such line (added on the website, or while he
// was asking something else) are in one text minutes later (functions/sendCoverAsks.ts).
//
//   state.cover_ask -> { at, last, books: [{ id, title, author, told }] }. last: it was the last
//     thing he said, so a "no" is about it. told: he has asked about this one.
import { cleanAuthor, norm, titlesAgree } from './conversation.js';
import { say } from './lang.js';
import { differ } from './shelfPhoto.js';
import { distance } from './spines.js';

const HOUR = 3600000;
const WAITS = 30 * 24 * HOUR;
const MOST = 80;
const NAMED = 3;
const now = (deps) => (deps.now?.() || new Date()).getTime();
const short = (t) => String(t || '').split(/[:(]/)[0].trim() || String(t || '');
const latin = (s) => /\p{Script=Latin}/u.test(s || '');

export const waitingCovers = (state, at) => (state.cover_ask?.books?.length && at - state.cover_ask.at < WAITS ? state.cover_ask : null);

export const coverNames = (books, lang) => {
  const titles = books.slice(0, NAMED).map((b) => short(b.title)).join(', ');
  return books.length > NAMED ? say(lang, '{titles} and {count} more', { titles, count: books.length - NAMED }) : titles;
};
export const coverRequest = (books, lang) => (books.length === 1
  ? say(lang, "I couldn't find a cover for {title}. Send me a photo of the front and I'll add it.", { title: short(books[0].title) })
  : say(lang, "I couldn't find covers for {titles}. Send me a photo of each front, one book at a time, and I'll add them.", { titles: coverNames(books, lang) }));

export const notCut = (book, lang) => say(lang, "I couldn't cut the cover out of that photo. Send me one of just the front of {title}, all of it showing and without glare.", { title: short(book.title) });

const entry = (b) => ({ id: b.id, title: b.title, author: b.author || '' });
const together = (state, books, at) => {
  const ids = new Set(books.map((b) => b.id));
  return [...(waitingCovers(state, at)?.books || []).filter((b) => !ids.has(b.id)), ...books.map(entry)].slice(-MOST);
};

// The state after he texted them about these books.
export const toldAbout = (state, books, at) => ({ ...state, cover_ask: { at, last: true, books: together(state, books, at).map((b) => ({ ...b, told: true })) } });

// added: books just saved. -> { state, line, asked }: line is what to add to the answer, if
// anything, and asked the ids of the books it's about.
// hold: the answer already asks for something, so these wait for the next time he adds books.
// tried: they just sent its front, and the cover couldn't be cut out of it.
export function askForCovers({ lang }, added, deps, state, hold, tried = false) {
  const bare = deps.photoCover ? added.filter((b) => b.id && !b.cover_image) : [];
  if (!bare.length) return { state, line: '', asked: [] };
  const at = now(deps);
  const books = together(state, bare, at);
  const fresh = books.filter((b) => !b.told);
  const line = hold ? '' : tried && fresh.length === 1 ? notCut(fresh[0], lang) : coverRequest(fresh, lang);
  return { state: { ...state, cover_ask: { at, last: !!line, books: line ? books.map((b) => ({ ...b, told: true })) : books } }, line, asked: line ? books.filter((b) => !b.told).map((b) => b.id) : [] };
}

// By the same author, with every word of the title on the cover, give or take a letter: "The Hirsch
// Pirkei Avos" is the "Pirkei Avot" by Hirsch he asked about.
const surname = (a) => cleanAuthor(a || '').toLowerCase().split(' ').pop();
function spelledAlike(cover, book) {
  if (!surname(cover.author) || surname(cover.author) !== surname(book.author)) return false;
  const words = (t) => norm(t).split(' ').filter((w) => w.length > 2 && w !== surname(book.author));
  const [seen, wanted] = [words(cover.title), words(book.title)];
  return wanted.some((w) => w.length > 3) && wanted.every((w) => seen.some((s) => s === w || (Math.min(s.length, w.length) > 3 && distance(s, w) <= 1)));
}

// Which of the books he asked about this photo shows. seen: what identify read.
function shown(seen, ask, books, at) {
  if (seen.shelf || seen.books.length > 1) return null;
  const [guess] = seen.books;
  const read = guess && !/^ISBN [\dX]{10,13}$/.test(guess.title || '') ? guess.title : '';
  const same = read ? books.filter((b) => titlesAgree(read, b.title) && !differ(guess, b)) : [];
  const hit = same.find((b) => surname(guess.author) && surname(guess.author) === surname(b.author)) || same[0]
    || (read && books.find((b) => spelledAlike(guess, b) && !differ(guess, b)));
  if (hit) return hit;
  // Right after he asked about one book: a cover he can't read, or whose title the catalogue has in other letters.
  const sole = books.length === 1 && at - ask.at < 2 * HOUR ? books[0] : null;
  return sole && (read ? latin(read) !== latin(sole.title) : !guess?.isbn) ? sole : null;
}

// The answer to a photo of the cover he asked for, or null when it's a photo of something else.
export async function handleCoverPhoto(user, image, seen, deps, state) {
  const { lang } = user;
  const at = now(deps);
  const ask = waitingCovers(state, at);
  if (!ask) return null;
  // They may have removed it since, or added a cover on the website.
  const bare = new Set((await deps.existingBooks(user)).filter((b) => !b.cover_image).map((b) => b.id));
  const books = ask.books.filter((b) => bare.has(b.id));
  const book = shown(seen, ask, books, at);
  if (!book) return null;
  const url = await deps.photoCover(user, seen.image || image);
  const reply = (text, left, last) => ({ kind: 'cover', state: { ...state, photo_book: { id: book.id, title: book.title, at }, pending: [], recent_dupes: [], cover_ask: left.length ? { at, last, books: left } : null }, replies: [text] });
  if (!url) {
    if (seen.books[0]?.isbn) return null; // the back, which fills in its details
    return reply(notCut(book, lang), books, true);
  }
  await deps.setCover(book.id, url);
  const left = books.filter((b) => b.id !== book.id);
  const told = left.filter((b) => b.told);
  return reply([say(lang, "✓ {title} was on your shelf without a cover, and I've added the cover now.", { title: short(book.title) }), told.length && say(lang, 'Still without one: {titles}.', { titles: coverNames(told, lang) })].filter(Boolean).join(' '), left, false);
}

// The website's "Add cover": the same, for the book they tapped.
// runs(user, book): whether it's on the shelf they run (household.ts).
export async function addCover(user, { book_id, photo }, { book, photoCover, setCover, runs = (u, b) => String(b.owner_email).toLowerCase() === u.email.toLowerCase() }) {
  const mine = typeof book_id === 'string' && await book(book_id);
  if (!mine || !(await runs(user, mine))) return { status: 404, error: 'Book not found' };
  if (mine.cover_image) return { cover_image: mine.cover_image };
  const cover_image = await photoCover(user, { data: photo });
  if (!cover_image) return { status: 422, error: 'no cover' };
  await setCover(mine.id, cover_image);
  return { cover_image };
}
