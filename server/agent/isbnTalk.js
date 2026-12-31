// Books by their ISBN: one typed in a message, one read off a photo that no catalogue
// has, and questions about it ("can you look up this ISBN?").
//
//   state.isbn_ask  -> { isbn, maybe }: we asked which book this is. Their next message, or a
//                      photo of the front cover, answers it.
//   state.last_isbn -> { isbn, title, at }: the last one no catalogue had, for questions.
import { findOnShelf, lookupAll, titlesAgree } from './conversation.js';
import { toIsbn13, validIsbn } from './isbn.js';
import { say } from './lang.js';
import { handleReading, readingPhoto } from './reading.js';
import { warm } from './cheer.js';
import { distance } from './spines.js';

const HOUR = 3600000;
const short = (t) => String(t).split(':')[0].trim();

// A book read from a photo by its ISBN alone is titled "ISBN 978…" (vision.js).
// "ISBN 9780306406157" and "ISBN: 0-306-40615-2" are what the back of a book says, not its title. The
// catalogue also has a book called just "Isbn", which would fit all of those.
export const onlyIsbn = (title) => /^\W*isbn(?:[-\s]?1[03])?\b[\W\d]*x?\W*$/i.test(title || '');
export const untitled = (guess) => !guess?.title || onlyIsbn(guess.title);

const askTitle = (lang, isbn) => say(lang, "I read the ISBN {isbn}, but the book catalogues don't have it. What's the title?", { isbn });
// maybe: the title of a book it could be, which a yes confirms.
export const whichBook = (user, isbn, state, maybe = '') => ({
  kind: 'isbn',
  state: { ...state, isbn_ask: { isbn, ...(maybe && { maybe }) }, last_isbn: { isbn, at: Date.now() } },
  replies: [maybe ? say(user.lang, "I read the ISBN {isbn}, but the book catalogues don't have it. Is it {title}? Reply yes, or tell me the title.", { isbn, title: short(maybe) }) : askTitle(user.lang, isbn)],
});

// Digits skipped or doubled when an ISBN was read off a photo ("8883" for "88883") move all those
// after them. Two books by one publisher differ only in the last digits, so they never look like this.
export const slipped = (a, b) => {
  const [x, y] = [toIsbn13(a), toIsbn13(b)];
  return !!x && !!y && x !== y && distance(x, y) <= 2 && [...x].filter((d, i) => d !== y[i]).length > 2;
};

// The book on their shelf that a back no catalogue knows probably belongs to, as he asks about it:
// one whose ISBN was nearly read; the one their last photo was of (state.photo_book); or the only one
// of those just added that has no ISBN, or only a guessed one (needs_isbn).
export function backOf(isbn, added, last, existing, at) {
  const near = existing.filter((b) => slipped(isbn, b.isbn));
  if (near.length === 1) return near[0].title;
  const open = existing.filter((b) => !b.isbn || b.needs_isbn);
  const shown = at - last?.at < 2 * HOUR && open.find((b) => b.id === last.id);
  if (shown) return shown.title;
  if (!(at - added?.at < 2 * HOUR)) return '';
  const ids = added.books.map((b) => b.id);
  const bare = open.filter((b) => ids.includes(b.id));
  return bare.length === 1 ? bare[0].title : '';
}

// { isbn } for one typed out, { misread } when its digits don't add up, { about } for a
// question about ISBNs without a number, else null. Ten digits alone may be a phone
// number, so those need the word or an ISBN's dashes.
export function readIsbn(text) {
  const t = String(text || '');
  const word = /isbn/i.test(t);
  const numbers = t.match(/(?<![\d+])\d(?:[\s-]?\d){8,11}[\s-]?[\dXx](?!\d)/g) || [];
  for (const n of numbers) {
    const isbn = toIsbn13(n);
    const digits = n.replace(/[\s-]/g, '');
    if (isbn && (word || /^97[89]\d{10}$/.test(digits) || n.split('-').length === 4)) return { isbn };
  }
  if (!word) return null;
  return numbers.length ? { misread: true } : { about: true };
}

// The book they were just talking about, when it still has no ISBN or only a guessed one
// (needs_isbn, bookDetails.js): one that isn't on Shelf, or one on their shelf added from its cover.
async function lacksIsbn(user, last, deps) {
  if (!last?.id || !(Date.now() - last.at < HOUR)) return null;
  if (last.edition) return validIsbn(last.edition.isbn13) ? null : { edition: last.edition, title: last.edition.title };
  const mine = last.book_id && deps.existingBooks ? (await deps.existingBooks(user)).find((b) => b.id === last.book_id) : null;
  return mine && (!mine.isbn || mine.needs_isbn) && deps.updateBook ? { mine, title: mine.title } : null;
}

async function giveIsbn(user, last, book, isbn, match, told, deps, state) {
  const pages = told?.pages || match?.pages || 0;
  const { title } = book;
  const details = { ...match, title, author: (book.edition || book.mine).author || match?.author || '', isbn13: isbn, isbn10: '', ...(pages && { pages }) };
  if (book.mine) await deps.updateBook(book.mine.id, details, user);
  const edition = book.edition && { ...book.edition, ...details, cover_image: book.edition.cover_image || match?.cover_image, needs_isbn: undefined };
  const out = await handleReading(user, { kind: 'reading', item: { id: last.id, book_id: last.book_id, title }, page: told?.page, percent: told?.percent, pages, edition }, deps, state, last);
  const [first, ...more] = out.replies;
  return {
    ...out,
    state: { ...out.state, last_isbn: { isbn, title, at: Date.now(), known: !!match } },
    replies: [`${say(user.lang, "✓ Got it, that's the ISBN of {title}.", { title: short(title) })}\n${first}`, ...more],
  };
}

// "177. Here's the ISBN", after "How many pages does it have?"
async function toldWithIsbn(caption, last, deps) {
  const n = Number(caption.match(/^\D{0,20}?(\d{1,5})(?![\d-])/)?.[1]);
  if (n && last.ask === 'total' && n >= (last.page || 0)) return { pages: n };
  if (n && last.ask === 'page') return { page: n };
  return caption ? readingPhoto(caption, null, deps) : null;
}

// A photo of the back of the book they were just talking about. Null when it isn't that.
export async function handleBackPhoto(user, seen, caption, last, deps, state) {
  const [guess] = seen.books;
  if (seen.books.length !== 1 || !validIsbn(guess.isbn)) return null;
  const book = await lacksIsbn(user, last, deps);
  if (!book || (!untitled(guess) && !titlesAgree(guess.title, book.title))) return null;
  const [found] = await lookupAll([{ ...guess, title: '' }], user, deps);
  if (found && !titlesAgree(found.title, book.title)) return null;
  return giveIsbn(user, last, book, toIsbn13(guess.isbn), found, await toldWithIsbn(caption, last, deps), deps, state);
}

export async function handleIsbn(user, asked, deps, state, last) {
  const { lang } = user;
  const reply = (text, more = {}) => ({ kind: 'isbn', state: { ...state, ...more }, replies: [text] });
  if (asked.misread) return reply(say(lang, "That ISBN doesn't add up, so one of its digits may be wrong. Check it, or send me a photo of the barcode."));
  const recent = state.last_isbn && Date.now() - state.last_isbn.at < HOUR ? state.last_isbn : null;
  if (asked.about && !recent) return reply(say(lang, "Send me the ISBN (the number by the barcode on the back), typed or as a photo, and I'll look it up."));
  if (asked.about && recent.title) {
    const vars = { isbn: recent.isbn, title: short(recent.title) };
    return reply(recent.known ? say(lang, 'The ISBN {isbn} is {title}.', vars)
      : say(lang, "The ISBN {isbn} is saved with {title}. The book catalogues don't have it, so there are no more details to add.", vars));
  }

  const isbn = asked.isbn || recent.isbn;
  const [match] = await lookupAll([{ title: '', isbn }], user, deps);
  const book = asked.isbn ? await lacksIsbn(user, last, deps) : null;
  if (book && (!match || titlesAgree(match.title, book.title))) return giveIsbn(user, last, book, isbn, match, null, deps, state);
  if (!match) return whichBook(user, isbn, state);
  // The answer to "What book are you reading?"
  if (deps.reading && ['start', 'title'].includes(last?.ask) && [undefined, 'reading'].includes(last.asked?.kind)) {
    return handleReading(user, { kind: 'reading', page: last.asked?.page, title: match.title, author: match.author, edition: match }, deps, state, last);
  }
  const mine = deps.existingBooks ? findOnShelf(match, await deps.existingBooks(user)) : null;
  if (mine) return reply(say(lang, '{title} is already on your shelf.', { title: short(mine.title) }));
  const what = `${short(match.title)}${match.author ? ` ${say(lang, 'by')} ${match.author}` : ''}`;
  return reply(`${say(lang, 'That looks like {what}. Should I add it to your shelf?', { what })}\n${say(lang, 'Reply yes to add it, no to skip it, or tell me the right title.')}`,
    { pending: [{ guess: { title: match.title, author: match.author }, match }], recent_dupes: [] });
}

// They told us which book it is: "Dreams by Jane Doe". It keeps its ISBN.
// sure: the words are a book's whole title, not to be split at "by".
export async function nameIsbn(user, words, { isbn }, deps, state, sure = false) {
  const { lang } = user;
  const said = words.replace(/[.!]+$/, '').trim();
  const by = sure ? null : said.match(/^(.+?)\s+(?:by|מאת|של)\s+(.+)$/i);
  const book = { title: by ? by[1].trim() : said, author: by ? by[2].trim() : '', isbn13: isbn };
  const mine = deps.existingBooks ? findOnShelf(book, await deps.existingBooks(user)) : null;
  const title = short(mine?.title || book.title);
  // Nearly the ISBN it already has: that one is right, and this one was misread.
  const right = mine && slipped(isbn, mine.isbn) ? toIsbn13(mine.isbn) : isbn;
  const last_isbn = { isbn: right, title, at: Date.now() };
  if (mine) {
    if (right !== isbn && !mine.needs_isbn) return { kind: 'isbn', state: { ...state, last_isbn }, replies: [say(lang, "✓ Got it, that's the ISBN of {title}.", { title })] };
    if ((!mine.isbn || mine.needs_isbn) && deps.updateBook) {
      await deps.updateBook(mine.id, { title: mine.title, isbn13: right }, user);
      return { kind: 'isbn', state: { ...state, last_isbn }, replies: [say(lang, "✓ Got it, that's the ISBN of {title}.", { title })] };
    }
    return { kind: 'isbn', state, replies: [say(lang, '{title} is already on your shelf.', { title })] };
  }
  const { added } = await deps.addBooks(user, [book]);
  if (!added.length) return { kind: 'isbn', state: { ...state, isbn_ask: { isbn } }, replies: [say(lang, "Sorry, that didn't work. Try again in a minute.")] };
  return { kind: 'isbn', state: { ...state, last_isbn }, added: added.length, replies: [warm(lang, say(lang, '✓ Added {titles}.', { titles: title }), 'added', title)] };
}
