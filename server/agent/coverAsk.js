// Books he added that have no cover anywhere: he asks for a photo of the front, cuts the cover out
// of it and puts it on the book (Shimon, December 2026). Asked once per book, as a line in the
// message that says they were added, never in one of its own.
//
//   state.cover_ask -> { at, last, books: [{ id, title, author, told }] }. last: it was the last
//     thing he said, so a "no" is about it. told: he has asked about this one.
import { cleanAuthor, titlesAgree } from './conversation.js';
import { say } from './lang.js';
import { differ } from './shelfPhoto.js';

const HOUR = 3600000;
const WAITS = 30 * 24 * HOUR;
const MOST = 80;
const NAMED = 3;
const now = (deps) => (deps.now?.() || new Date()).getTime();
const short = (t) => String(t || '').split(/[:(]/)[0].trim() || String(t || '');
const latin = (s) => /\p{Script=Latin}/u.test(s || '');

export const waitingCovers = (state, at) => (state.cover_ask?.books?.length && at - state.cover_ask.at < WAITS ? state.cover_ask : null);

const names = (books, lang) => {
  const titles = books.slice(0, NAMED).map((b) => short(b.title)).join(', ');
  return books.length > NAMED ? say(lang, '{titles} and {count} more', { titles, count: books.length - NAMED }) : titles;
};
const request = (books, lang) => (books.length === 1
  ? say(lang, "I couldn't find a cover for {title}. Send me a photo of the front and I'll add it.", { title: short(books[0].title) })
  : say(lang, "I couldn't find covers for {titles}. Send me a photo of each front, one book at a time, and I'll add them.", { titles: names(books, lang) }));

// added: books just saved. -> { state, line }: line is what to add to the answer, if anything.
// hold: the answer already asks for something, so these wait for the next time he adds books.
export function askForCovers({ lang }, added, deps, state, hold) {
  const bare = deps.photoCover ? added.filter((b) => b.id && !b.cover_image) : [];
  if (!bare.length) return { state, line: '' };
  const at = now(deps);
  const books = [...(waitingCovers(state, at)?.books || []), ...bare.map((b) => ({ id: b.id, title: b.title, author: b.author || '' }))].slice(-MOST);
  const line = hold ? '' : request(books.filter((b) => !b.told), lang);
  return { state: { ...state, cover_ask: { at, last: !!line, books: line ? books.map((b) => ({ ...b, told: true })) : books } }, line };
}

// Which of the books he asked about this photo shows. seen: what identify read.
function shown(seen, ask, books, at) {
  if (seen.shelf || seen.books.length > 1) return null;
  const [guess] = seen.books;
  const read = guess && !/^ISBN [\dX]{10,13}$/.test(guess.title || '') ? guess.title : '';
  const surname = (a) => cleanAuthor(a).toLowerCase().split(' ').pop();
  const same = read ? books.filter((b) => titlesAgree(read, b.title) && !differ(guess, b)) : [];
  const hit = same.find((b) => surname(guess.author || '') && surname(guess.author || '') === surname(b.author || '')) || same[0];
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
  const reply = (text, left, last) => ({ kind: 'cover', state: { ...state, pending: [], recent_dupes: [], cover_ask: left.length ? { at, last, books: left } : null }, replies: [text] });
  if (!url) {
    if (seen.books[0]?.isbn) return null; // the back, which fills in its details
    return reply(say(lang, "I couldn't cut the cover out of that photo. Send me one of just the front of {title}, all of it showing and without glare.", { title: short(book.title) }), books, true);
  }
  await deps.setCover(book.id, url);
  const left = books.filter((b) => b.id !== book.id);
  const told = left.filter((b) => b.told);
  return reply([say(lang, "✓ {title} was on your shelf without a cover, and I've added the cover now.", { title: short(book.title) }), told.length && say(lang, 'Still without one: {titles}.', { titles: names(told, lang) })].filter(Boolean).join(' '), left, false);
}

// The website's "Add cover": the same, for the book they tapped.
export async function addCover(user, { book_id, photo }, { book, photoCover, setCover }) {
  const mine = typeof book_id === 'string' && await book(book_id);
  if (!mine || String(mine.owner_email).toLowerCase() !== user.email.toLowerCase()) return { status: 404, error: 'Book not found' };
  if (mine.cover_image) return { cover_image: mine.cover_image };
  const cover_image = await photoCover(user, { data: photo });
  if (!cover_image) return { status: 422, error: 'no cover' };
  await setCover(mine.id, cover_image);
  return { cover_image };
}
