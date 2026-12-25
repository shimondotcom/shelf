// Where people are in the books they're reading: "I'm on page 120 of Sapiens", then just
// "135" the next day, "what page am I on?", "I finished it". The book can be their own,
// borrowed, or not on Shelf at all.
//
// The model (interpret.js) reads whole sentences; a page number or "finished" on its own is
// read here. Nothing needs a yes first: a wrong page is fixed by sending the right one.
// What Dewey is waiting for is kept in state.reading, and any other message drops it.
//
// deps (readingDeps.js):
//   reading(user)           -> { reading: [{ id, book_id, title, author, page, pages, percent }], streak }
//   saveReading(user, ask)  -> what functions/shared/reading.ts saveReading returns
//   findEdition(user, { title, author }) -> { title, author, pages, cover_image } or null
//   myBooks(user), borrowedBooks(user)   as in about.js
//   addBooks(user, books), existingBooks(user)   as in conversation.js, for a book sent as a photo

import { titlesAgree } from './conversation.js';
import { say, sayN } from './lang.js';
import { NO, YES, byTitle } from './tasks.js';

export const READING = ['reading', 'finished', 'stop_reading', 'my_reading'];
const ACTION = { reading: 'update', finished: 'finish', stop_reading: 'stop' };

const PAGE = /^(?:(?:ok|okay|hi|hey)[\s,]+)?(?:(?:i'?m|i am|im|אני)\s+)?(?:now\s+)?(?:(?:up\s+to|on|at|got\s+to|reached)\s+)?(?:page|pg?\.?|ב?עמוד|ב?עמ['׳]?)\s*(\d{1,5})(?:\s+(?:now|today|עכשיו|היום))?[\s.!]*$/i;
const NUMBER = /^(\d{1,5})[\s.!]*$/;
const FINISHED = /^(?:(?:i\s+|i['’]?m\s+|i['’]ve\s+)?(?:just\s+)?(?:finished|done reading)(?:\s+(?:it|the book|reading))?|סיימתי(?:\s+(?:אותו|את הספר|לקרוא))?)[\s.!🎉]*$/i;
// The question that starts someone off with Dewey. A photo of the book answers it, with the
// page as its caption or in the next message.
export const OPENER = "What book are you reading? Send me a photo of it and tell me what page you're on.";
const NOTHING = /^(?:nothing|none|nope|skip|כלום|שום דבר)[\s.!]*$/i;
const MOST = 9;
const HOUR = 3600000;

const short = (t) => String(t).split(':')[0].trim();
const lines = (...l) => l.filter(Boolean).join('\n');

// A short answer about their book, or null. `last` is state.reading: what was asked, or
// just the book we last talked about. `other`: it already means something else.
export function readReading(text, last, other = false, now = Date.now()) {
  const t = String(text || '').trim();
  const page = Number(t.match(PAGE)?.[1]);
  if (page) return { kind: 'reading', page };
  if (FINISHED.test(t)) return { kind: 'finished' };
  if (!last || last.ask === 'photo') return null;
  const n = Number(t.match(NUMBER)?.[1]);
  if (last.ask === 'pick') {
    const hits = n ? [last.books[n - 1]].filter(Boolean) : other ? [] : byTitle(t, last.books);
    return hits.length === 1 ? { ...last.asked, item: hits[0] } : NO.test(t) ? { no: true } : null;
  }
  if (last.ask === 'own' && YES.test(t)) return { kind: 'own' };
  // One word is the title. Anything longer goes to the model, which knows what was asked.
  if (last.ask === 'start') {
    if (NO.test(t) || NOTHING.test(t)) return { no: true };
    return other || n || /\s|[?？؟]|\p{Script=Han}{4}/u.test(t) ? null : { kind: 'reading', title: t.replace(/[.!]+$/, '') };
  }
  if (last.ask === 'page' && last.edition && NO.test(t)) return { kind: 'reading', wrong: true };
  if (last.ask === 'finish' && YES.test(t)) return { kind: 'finished' };
  // "How many pages does it have?": a smaller number, or one sent much later, is the page.
  if (n && last.ask === 'total' && n >= last.page && now - last.at < HOUR) return { kind: 'reading', pages: n };
  if (n && last.ask !== 'title') return { kind: 'reading', page: n };
  if (last.ask && NO.test(t)) return { no: true };
  if (last.ask === 'title' && !other && t.length <= 120 && !/[?？؟]/.test(t)) return { ...last.asked, title: t.replace(/[.!]+$/, '') };
  return null;
}

// "Sapiens: page 120 of 464 (26%)"
function place(b, lang) {
  const vars = { title: short(b.title), page: b.page, pages: b.pages, percent: b.percent };
  return !b.page ? vars.title : b.pages ? say(lang, '{title}: page {page} of {pages} ({percent}%)', vars) : say(lang, '{title}: page {page}', vars);
}
const inARow = (n, lang) => (n > 1 ? say(lang, '🔥 {count} days in a row.', { count: n }) : '');

// "Nice job! 7 more pages 🎉": a different one each time, from `turn`.
const CHEERS = [
  (lang) => [say(lang, 'Nice job!'), '🎉'],
  (lang) => [say(lang, 'Way to go!'), '👏'],
  (lang) => [say(lang, 'Look at you go!'), '💪'],
  (lang) => [say(lang, 'Well done!'), '🙌'],
  (lang) => [say(lang, "You're on a roll!"), '✨'],
  (lang) => [say(lang, 'Love it!'), '📚'],
];
function cheer(turn, gained, lang) {
  const [words, emoji] = CHEERS[turn % CHEERS.length](lang);
  return `${words} ${sayN(lang, gained, '{count} more page', '{count} more pages')} ${emoji}`;
}

export async function handleReading(user, asked, deps, before, last = null) {
  const { lang } = user;
  const state = { ...before, offer: null, browse: null, reading: null };
  const out = (reading, ...reply) => ({ kind: 'reading', state: { ...state, reading: reading && { ...reading, at: Date.now() } }, replies: [lines(...reply)] });
  if (asked.no) return out(null, say(lang, "OK, I'll leave it as it is."));
  const { kind, title = '', author = '' } = asked;
  // We read the photo wrong: forget that book.
  if (last?.ask === 'page' && last.edition && kind === 'reading' && (asked.wrong || (title && !byTitle(title, [last.edition]).length))) {
    await deps.saveReading(user, { action: 'stop', id: last.id });
    if (asked.wrong) return out({ ask: 'title', asked: { kind } }, say(lang, 'Which book? Tell me its title.'));
  }
  const { reading, streak } = await deps.reading(user);
  if (kind === 'own') {
    const { added } = await deps.addBooks(user, [last.edition]);
    const mine = added.length ? byTitle(last.edition.title, await deps.existingBooks(user))[0] : null;
    if (!mine) return out(null, say(lang, "Sorry, that didn't work. Try again in a minute."));
    await deps.saveReading(user, { action: 'update', id: last.id, book_id: mine.id });
    return out({ id: last.id, book_id: mine.id }, say(lang, '✓ Added {titles}.', { titles: short(mine.title) }), say(lang, "It's marked as reading on your shelf, so nobody asks for it."));
  }
  const none = () => out({ ask: 'title', asked: { kind: 'reading' } }, say(lang, "You haven't told me what you're reading yet. What's the title?"));

  if (kind === 'my_reading') {
    const named = title ? byTitle(title, reading) : [];
    const books = named.length ? named : reading;
    if (!books.length) return none();
    if (books.length > 1) return out(null, say(lang, "📖 You're reading:"), ...books.slice(0, 15).map((b) => `• ${place(b, lang)}`), inARow(streak, lang));
    const [b] = books;
    const left = b.pages && b.page ? b.pages - b.page : 0;
    return out({ id: b.id, book_id: b.book_id }, `📖 ${place(b, lang)}`,
      left > 0 && sayN(lang, left, '{count} page to go.', '{count} pages to go.'),
      !b.page && say(lang, 'What page are you on?'), inARow(streak, lang));
  }

  const ask = { kind, page: asked.page || 0, pages: asked.pages || 0, percent: asked.percent || 0 };
  const pick = (books) => out({ ask: 'pick', asked: ask, books: books.map(({ id, book_id, title: t }) => ({ id, book_id, title: t })) },
    say(lang, 'Which one?'), ...books.map((b, i) => `${i + 1}. ${short(b.title)}`), say(lang, 'Reply with a number.'));
  const which = () => out({ ask: 'title', asked: ask }, say(lang, 'Which book? Tell me its title.'));

  let book = asked.item || null;
  if (!book && title) {
    const active = byTitle(title, reading);
    if (active.length > 1) return active.length <= MOST ? pick(active) : which();
    [book = null] = active;
    if (!book && kind === 'stop_reading') return out(null, say(lang, "I'm not keeping track of {title}.", { title }));
    if (!book) {
      const [borrowed, mine] = await Promise.all([deps.borrowedBooks(user), deps.myBooks(user)]);
      // The copy in their hands first, then the one on their shelf; two copies count once.
      const seen = new Set();
      const shelf = byTitle(title, [...borrowed, ...mine.filter((b) => b.status !== 'checked_out'), ...mine.filter((b) => b.status === 'checked_out')])
        .filter((b) => { const k = short(b.title).toLowerCase(); return !seen.has(k) && seen.add(k); });
      if (shelf.length > 1 && shelf.length <= MOST) return pick(shelf.map((b) => ({ id: '', book_id: b.id, title: b.title })));
      if (shelf.length === 1) book = { book_id: shelf[0].id, title: shelf[0].title };
      else {
        const known = asked.edition || await deps.findEdition(user, { title, author }).catch((e) => { console.error('agent findEdition', e.message); return null; });
        book = known && titlesAgree(title, known.title) ? { ...known, title: known.title } : { title, author };
      }
    }
  } else if (!book) {
    const same = last && reading.find((b) => (last.id ? b.id === last.id : last.book_id && b.book_id === last.book_id));
    if (same) book = same;
    else if (reading.length === 1) [book] = reading;
    else if (reading.length) return reading.length <= MOST ? pick(reading) : which();
    else if (kind === 'stop_reading') return none();
    else return which();
  }

  const r = await deps.saveReading(user, {
    action: ACTION[kind], id: book.id || '', book_id: book.book_id || '', title: book.title, author: book.author, cover_image: book.cover_image,
    page: ask.page || undefined, pages: ask.pages || (book.id || book.book_id ? undefined : book.pages) || undefined, percent: ask.percent || undefined,
  });
  const { item } = r;
  const name = { title: short(item.title) };
  const freed = r.freed && say(lang, 'People can borrow it from your shelf again.');
  if (kind === 'stop_reading') return out(null, say(lang, 'OK, I stopped keeping track of {title}.', name), freed);
  if (kind === 'finished') {
    return out(null, say(lang, '🎉 You finished {title}!', name),
      r.finished_this_year > 1 && say(lang, "That's {count} books this year.", { count: r.finished_this_year }), freed);
  }

  const marked = r.marked && say(lang, "It's marked as reading on your shelf, so nobody asks for it.");
  // From a photo of a book that isn't on Shelf: it may belong on their shelf.
  const edition = !item.book_id && (asked.edition || (last?.id === item.id && last.edition)) || undefined;
  const here = { id: item.id, book_id: item.book_id, ...(edition && { edition }) };
  if (!item.page) return out({ ...here, ask: 'page' }, say(lang, "📖 You're reading {title}. What page are you on?", name), marked);

  const total = !item.pages && (r.outgrown
    ? say(lang, 'I thought it had {pages} pages. How many does yours have?', { pages: r.outgrown })
    : r.started && say(lang, 'How many pages does it have?'));
  const atEnd = item.pages && item.page >= item.pages;
  if (r.gained > 0) state.cheers = (state.cheers || 0) + 1;
  return out({ ...here, ...(total ? { ask: 'total', page: item.page } : atEnd ? { ask: 'finish' } : edition ? { ask: 'own' } : {}) },
    r.gained > 0 && cheer(state.cheers - 1, r.gained, lang),
    `📖 ${place(item, lang)}`,
    r.first_today && inARow(r.streak, lang),
    marked, total,
    atEnd && say(lang, 'Did you finish it?'),
    edition && !total && !atEnd && say(lang, 'Is it your own copy? I can put it on your shelf.'));
}

// Is this photo the book they're reading? { page } when it is: they were asked for it, or
// the caption says so.
export async function readingPhoto(caption, last, deps) {
  if (['start', 'photo', 'title'].includes(last?.ask) && [undefined, 'reading'].includes(last.asked?.kind)) {
    const n = Number(caption.match(NUMBER)?.[1]);
    return { page: readReading(caption, null)?.page || n || last.asked?.page || 0 };
  }
  const said = readReading(caption, null);
  if (said?.page) return { page: said.page };
  if (!deps.classify || !/\s/.test(caption)) return null;
  const c = await deps.classify(caption).catch((e) => { console.error('agent classify', e.message); return null; });
  return c?.intent === 'reading' ? { page: c.page || 0, pages: c.pages || 0, percent: c.percent || 0 } : null;
}

// `match` finds the one book in the photo in the catalogue, or null.
export async function handleReadingPhoto(user, asked, guess, match, deps, state, last) {
  const found = match && (match.via === 'isbn' || titlesAgree(guess.title, match.title)) ? match : null;
  const edition = found || (guess?.title ? { title: guess.title, author: guess.author, needs_isbn: true } : null);
  if (!edition) {
    return { kind: 'reading', state: { ...state, reading: { ask: 'title', asked: { kind: 'reading', ...asked }, at: Date.now() } }, replies: [say(user.lang, 'Which book? Tell me its title.')] };
  }
  return handleReading(user, { kind: 'reading', ...asked, title: edition.title, author: edition.author, edition }, deps, state, last);
}
