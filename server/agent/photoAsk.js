// A photo of a book isn't always one for their shelf (Shimon, 31 December 2026: "maybe they want to
// know, what are prices for the book ... or where they can get a copy of it"). What someone writes with
// a photo comes first: Dewey answers that, adds nothing, and then asks whether to add the book: he always
// asks, and never waits for them to know what to say (Shimon). One book without words gets a question, from
// anyone: "Do you want me to add it to your shelf, or give you a summary?" (Shimon's words). Several books,
// a photo he asked for, and books sent one after another are added right away.
//
//   state.photo_ask -> { books, at, ask, want, last, guess, unsure }: the books on their last photo.
//     ask: 'yes' (add them?), 'which' (shelf, or a summary?), 'title' (what's the right title?), 'after' (add
//       them, once they've said no to borrowing one), 'mine' (they said no) or '' (nothing was asked).
//     guess: what was read off that one book, and unsure: whether it may be another book.
//     want: what they wanted to know, because the photos of an album come one by one and only one has the words.
//     last: it's the last thing he said, so a plain yes is about it.
//   state.adding -> { at, n }: how many books they added lately, one after another.
//
// deps:
//   prices(user, books) -> [{ low, high, currency, source } | null], from a web search (prices.js)
//   newPrice(isbn)      -> what it costs new, in dollars, or null
import { chatsLeft, handleChat, remember } from './chat.js';
import { cleanAuthor, fills, findOnShelf, handleConfirmation, handlePhoto, lookupAll, pickMatch, titlesAgree } from './conversation.js';
import { amazonLink } from './beyond.js';
import { depositLine, handleFind, who } from './find.js';
import { untitled } from './isbnTalk.js';
import { toIsbn13 } from './isbn.js';
import { parseConfirmation } from './parse.js';
import { amount, countryFor, range, soldLink } from './prices.js';
import { NO } from './tasks.js';
import { say } from './lang.js';

const HOUR = 3600000;
export const MOST = 10;
const ALBUM = 2 * 60000;
const ROW = 15 * 60000;
const now = (deps) => deps.now?.() || new Date();
const short = (t) => { const s = String(t || '').split(/[:(]/)[0].trim() || String(t || ''); return s.length > 60 ? `${s.slice(0, 59).replace(/\s+\S*$/, '')}…` : s; };
const named = (b, lang) => `${short(b.title)}${b.author ? ` ${say(lang, 'by')} ${cleanAuthor(b.author)}` : ''}`;
const line = (...parts) => parts.filter(Boolean).join('\n\n');

// What a message with a photo, or right after one, wants to know. Null: the photo is for something else.
const WANTS = { book_price: 'price', get_copy: 'copy', find_book: 'copy', wish: 'copy', chat: 'about', recommend: 'about', popular: 'about' };
export const wantOf = (c) => (c?.intent === 'question' ? (c.topic === 'my_book' ? 'mine' : null) : WANTS[c?.intent] || null);

export const waitingPhoto = (state, at) => (state.photo_ask && at - state.photo_ask.at < 24 * HOUR ? state.photo_ask : null);
const recentPhoto = (state, at) => (state.photo_ask && at - state.photo_ask.at < HOUR ? state.photo_ask : null);
export const photoTitles = (state, at) => (recentPhoto(state, at)?.books || []).map((b) => `${short(b.title)}${b.author ? ` by ${cleanAuthor(b.author)}` : ''}`);
// The books on a photo that were added as usual, for "what's it worth?" afterwards.
export const shownBooks = (books, at) => (books.length && books.length <= MOST
  ? { books: books.map(({ title, author, isbn13, isbn }) => ({ title, author, isbn13: toIsbn13(isbn13 || isbn) || undefined })), at, ask: '' } : null);
// The rest of an album whose first photo had a question.
export const albumWant = (state, at) => (state.photo_ask?.want && state.photo_ask.last !== false && at - state.photo_ask.at < ALBUM ? state.photo_ask.want : null);

// Busy adding books: two or more just now. He doesn't ask about the next one.
export const addingNow = (state, at, least = 2) => state.adding?.n >= least && at - state.adding.at < ROW;

// The books they mean: those on their last photo, or one they name, with what the photo told about it.
export function meantBooks(state, titles, at) {
  const shown = recentPhoto(state, at)?.books || [];
  const said = titles.filter((b) => b.title?.trim());
  if (!said.length) return shown;
  return said.map((b) => shown.find((s) => titlesAgree(s.title, b.title)) || { title: b.title.trim(), author: b.author || '' });
}
// They want the books on the photo on their shelf after all: "ok, add it".
export function isPhotoAdd(state, titles, at) {
  const shown = recentPhoto(state, at);
  const said = titles.filter((b) => b.title?.trim());
  return !!shown?.ask && said.every((b) => shown.books.some((s) => titlesAgree(s.title, b.title)));
}

// -> { books, found, image } as read from the photos, or { many: true }.
async function readBooks(user, images, deps) {
  const found = [];
  let unreadable = 0;
  let picture = null;
  for (const image of images) {
    const r = await deps.identify(image);
    if (r.shelf) return { many: true };
    found.push(...r.books);
    unreadable += r.unreadable_count || 0;
    picture = r.image || image;
  }
  if (found.length > MOST) return { many: true };
  const results = found.length ? await lookupAll(found, user, deps) : [];
  const books = [];
  found.forEach((guess, i) => {
    const match = results[i];
    const isbn = toIsbn13(guess.isbn);
    const book = match ? { ...match, ...(match.via === 'title' && isbn && { isbn13: isbn, isbn10: '' }) }
      : untitled(guess) || guess.confidence === 'low' ? null : { title: guess.title, author: guess.author, ...(isbn ? { isbn13: isbn } : { needs_isbn: true }) };
    if (book && !findOnShelf(book, books)) books.push(book);
  });
  return { books, found, unreadable, sure: found.length === 1 && (results[0]?.via === 'isbn' || (found[0].confidence === 'high' && !results[0]?.doubtful)), image: images.length === 1 && found.length === 1 ? picture : null };
}
// The photo is gone once they answer, so its cover is cut out now, when no catalogue has one.
async function withCover(user, books, image, deps) {
  if (books.length !== 1 || !image || !deps.coverFor) return books;
  const [b] = books;
  if (b.cover_image && !await deps.blankCover?.(b.cover_image)) return books;
  return [{ ...b, cover_image: await deps.coverFor(user, b, image) || undefined }];
}

const yours = (lang, count) => (count === 1 ? say(lang, 'Do you want me to add it to your shelf?')
  : say(lang, 'Do you want me to add them to your shelf? Reply yes, or tell me which ones (like "1, 3").'));

// A photo with a question. Null when no book on it could be read: then it's handled like any photo.
export async function answerPhoto(user, images, want, words, deps, state) {
  const { lang } = user;
  const at = now(deps).getTime();
  const before = albumWant(state, at) === want ? state.photo_ask.books : [];
  const seen = await readBooks(user, images, deps);
  if (seen.many) return { kind: 'photo_ask', state, replies: [say(lang, 'I can look into up to 10 books at a time. Send me a photo of just those, covers or backs showing, with your question.')] };
  if (!seen.books.length) return null;
  const [books, existing] = await Promise.all([withCover(user, seen.books, seen.image, deps), deps.existingBooks ? deps.existingBooks(user) : []]);
  const all = [...before, ...books.filter((b) => !findOnShelf(b, before))].slice(-MOST);
  const news = all.filter((b) => !findOnShelf(b, existing));
  const out = want === 'mine' ? { kind: 'own', state, replies: [books.map((b) => say(lang, findOnShelf(b, existing) ? '{title} is already on your shelf.' : "{title} isn't on your shelf yet.", { title: short(b.title) })).join('\n')] }
    : await answerAbout(user, books, want, words, deps, state);
  // Looking for a copy, he may have a question of his own ("Want me to ask to borrow it?"), and that comes first.
  const ask = !news.length ? '' : out.state.offer ? 'after' : 'yes';
  return {
    ...out,
    state: { ...out.state, pending: [], photo_ask: { books: news.length ? news : books, at, ask, want } },
    replies: [...out.replies.slice(0, -1), line(out.replies.at(-1), ask === 'yes' && yours(lang, news.length))],
  };
}

// They don't want to borrow it, or to hear when someone has it: then maybe it's their own.
export function addAfter(user, answer, out, at) {
  const shown = recentPhoto(out.state, at);
  if (!answer.no || shown?.ask !== 'after' || out.kind !== 'offer_no') return out;
  return { ...out, state: { ...out.state, photo_ask: { ...shown, at, ask: 'yes', last: true } }, replies: [...out.replies.slice(0, -1), line(out.replies.at(-1), yours(user.lang, shown.books.length))] };
}

const which = (lang, book, unsure) => (unsure ? say(lang, "That looks like {book} (if it's another book, tell me the right title). Do you want me to add it to your shelf, or give you a summary?", { book: named(book, lang) })
  : say(lang, '{book}. Do you want me to add it to your shelf, or give you a summary?', { book: named(book, lang) }));

// One book without a word. Null when it isn't one book he can name, or it's on their shelf already:
// then it's handled like any photo.
export async function askFirst(user, images, deps, state) {
  const { lang } = user;
  const first = await deps.identify(images[0]);
  if (first.shelf || first.books.length !== 1 || (first.unreadable_count && !fills(first.books[0]))) return null;
  const [seen, existing] = await Promise.all([readBooks(user, images, deps), deps.existingBooks ? deps.existingBooks(user) : []]);
  if (seen.books?.length !== 1 || findOnShelf(seen.books[0], existing)) return null;
  const books = await withCover(user, seen.books, seen.image, deps);
  const { title, author, language, isbn, confidence, side, looks } = seen.found[0];
  return {
    kind: 'photo_ask',
    state: { ...state, pending: [], photo_ask: { books, at: now(deps).getTime(), ask: 'which', guess: { title, author, language, isbn, confidence, side, looks }, ...(!seen.sure && { unsure: true }) } },
    replies: [which(lang, books[0], !seen.sure)],
  };
}

// Another book before they answered about the first: they're sending several, so both are added, as if
// they were on one photo. Null when it isn't, or when it's the same book again, such as its back.
export async function nextInRow(user, image, deps, state) {
  const before = state.photo_ask;
  if (before?.ask !== 'which' || before.last === false || !before.guess || now(deps).getTime() - before.at >= ALBUM) return null;
  const seen = await deps.identify(image);
  if (seen.shelf || !seen.books.length || seen.books.some((b) => untitled(b) || titlesAgree(b.title, before.guess.title) || titlesAgree(b.title, before.books[0].title))) return null;
  const [first] = before.books;
  return handlePhoto(user, [image], {
    ...deps,
    identify: async () => ({ ...seen, books: [before.guess, ...seen.books] }),
    // The first photo is gone, but its cover was cut out already.
    ...(deps.coverFor && { coverFor: (u, b) => (titlesAgree(b.title, first.title) ? first.cover_image || null : deps.coverFor(u, b, seen.books.length === 1 ? seen.image || image : null)) }),
  }, { ...state, photo_ask: null });
}

// The right title of the book he wasn't sure of. Nothing is added before they say so.
export async function retitle(user, { title, author = '' }, deps, state) {
  const [found] = await deps.lookup([{ title, author }], user);
  const match = pickMatch({ title, author }, found);
  const book = match && !match.doubtful ? match : { title, author, needs_isbn: true };
  return { kind: 'photo_ask', state: { ...state, photo_ask: { books: [book], at: now(deps).getTime(), ask: 'which' } }, replies: [which(user.lang, book, false)] };
}

// said: in English (words.js) where he knows the words. -> { add: [books], want } | { no } | { want } | { title } | null
const SUMMARY = /\bsummar(?:y|ize|ise)\b|^(?:#?2|(?:the )?second(?: one)?|more|(?:tell me|know|to know) more(?: about (?:it|the book|this book))?|what(?:'s| is) it about)[.!? ]*$|תקציר|סיכום|^(?:עוד|לדעת עוד|ספר לי עוד|על מה הוא|על מה זה)[.!? ]*$/i;
const ADD = /^(?:#?1|(?:the )?first(?: one)?|yes|yeah|yep|sure|ok|okay|yes,? please|please|כן|כן בבקשה|בבקשה)[.! ]*$|\b(?:add|put)\b.*\b(?:it|this|shelf)\b|^(?:(?:on|to) )?(?:my |the )?shelf[.! ]*$|^(?:כן,? )?(?:תוסיף|תוסיפי|הוסף|להוסיף)(?: אותו| את זה)?(?: למדף(?: שלי)?)?[.! ]*$|^(?:על |ל)?המדף(?: שלי)?[.! ]*$/i;
const NOT_ADD = /\b(?:don'?t|do not|not|no)\b|(?:^|\s)(?:לא|אל)(?=\s|$)/i;
const TITLE = /^(?:(?:no|nope|לא)[,.]? )?(?:it'?s(?: called)?|it is|this is|the (?:right )?title is|זה|השם(?: הנכון)?(?: הוא)?)\s+(.{2,100}?)[.!]*$/i;
const MINE = /^(?:(?:yes|yeah|ok|okay),? )?(?:it'?s|it is|this is|this one is|they'?re|they are|these are|all) (?:all )?mine[.! ]*$|^(?:(?:זה|הוא|הם|הספר|זה הספר|אלה) )?(?:שלי|שלנו)[.! ]*$|^(?:please )?(?:add|put) (?:it|them|this|these)(?: all)?(?: (?:to|on) (?:my |the )?(?:shelf|library))?(?:,? please)?[.! ]*$/i;
export function readPhotoAsk(said, written, state, at) {
  const shown = waitingPhoto(state, at);
  if (!shown?.ask) return null;
  const t = String(said || '').trim().replace(/[’‘]/g, "'");
  if (MINE.test(t)) return { add: shown.books };
  if (shown.last === false || !t) return null;
  const right = shown.unsure && t.length <= 100 && !/[?？؟]/.test(t) ? String(written).trim().match(TITLE)?.[1] : null;
  if (shown.ask === 'title') return NO.test(t) ? { no: true } : right ? { title: right } : t.length > 1 && t.length <= 100 && !/[?？؟]/.test(t) ? { title: String(written).trim() } : null;
  if (shown.ask === 'which') {
    if (right) return { title: right };
    if (NO.test(t)) return shown.unsure ? { wrong: true } : { no: true };
    if (/^(?:both|both,? please|שניהם|גם וגם)[.! ]*$/i.test(t)) return { add: shown.books, want: 'about' };
    if (t.length > 60) return null;
    const add = ADD.test(t) && !NOT_ADD.test(t);
    return SUMMARY.test(t) ? { want: 'about', ...(add && !/^#?2/.test(t) && { add: shown.books }) } : add ? { add: shown.books } : null;
  }
  if (shown.ask !== 'yes') return null;
  if (NO.test(t)) return { no: true };
  const { actions, understood } = parseConfirmation(written, shown.books.length);
  if (!understood || actions.some((a) => a.kind === 'correct')) return null;
  const of = (kind) => actions.filter((a) => a.kind === kind).map((a) => a.n - 1);
  const [yes, no] = [of('accept'), of('reject')];
  if (actions.some((a) => a.kind === 'reject_rest')) return yes.length ? { add: shown.books.filter((_, i) => yes.includes(i)) } : { no: true };
  const add = shown.books.filter((_, i) => (yes.length && !actions.some((a) => a.kind === 'accept_rest') ? yes.includes(i) : !no.includes(i)));
  return add.length ? { add } : { no: true };
}

export async function handlePhotoAsk(user, answer, words, deps, state) {
  const { lang } = user;
  const shown = state.photo_ask;
  if (answer.no) return { kind: 'offer_no', state: { ...state, photo_ask: { ...shown, ask: 'mine' } }, replies: [say(lang, 'No problem!')] };
  if (answer.wrong) return { kind: 'photo_ask', state: { ...state, photo_ask: { ...shown, at: now(deps).getTime(), ask: 'title', last: true } }, replies: [say(lang, "OK. What's the right title?")] };
  if (answer.title) return retitle(user, { title: answer.title }, deps, state);
  if (answer.want && !answer.add) {
    const out = await answerAbout(user, shown.books, answer.want, words, deps, state);
    return { ...out, state: { ...out.state, photo_ask: { ...shown, ask: 'yes', last: true, at: now(deps).getTime() } }, replies: [...out.replies.slice(0, -1), line(out.replies.at(-1), yours(lang, shown.books.length))] };
  }
  const out = await handleConfirmation(user, 'yes', deps, { ...state, pending: answer.add.map((b) => ({ guess: { title: b.title, author: b.author }, match: b })), recent_dupes: [] });
  const done = { ...out, kind: 'photo_add', state: { ...out.state, photo_ask: { ...shown, ask: '' } } };
  if (!answer.want) return done;
  const more = await answerAbout(user, shown.books, answer.want, words, deps, done.state);
  return { ...done, state: more.state, replies: [...done.replies.slice(0, -1), line(done.replies.at(-1), more.replies[0])] };
}

// A price, a copy or the book itself, also for a book they only name.
export async function answerAbout(user, books, want, words, deps, state) {
  if (want === 'price') return tellPrices(user, books, words, deps, state);
  if (want === 'copy') return findCopies(user, books, deps, state);
  const titles = books.map((b) => `${short(b.title)}${b.author ? ` by ${cleanAuthor(b.author)}` : ''}`).join('; ');
  const out = deps.converse ? await handleChat(user, words ? `${words}\n(${books.length === 1 ? 'The book in my photo' : 'The books in my photo'}: ${titles})` : `Give me a short summary of ${books.length === 1 ? 'this book' : 'each of these books'}: what it's about, without spoilers. ${titles}`, deps, state) : null;
  return out || { kind: 'error', state, replies: [say(user.lang, 'Sorry, something went wrong on my end. Try that again in a minute.')] };
}

async function tellPrices(user, books, words, deps, state) {
  const { lang } = user;
  const at = now(deps);
  if (!chatsLeft(state, at)) return { kind: 'price', state, replies: [say(lang, "That's a lot of questions for one day! Ask me more tomorrow. I can still help with your books.")] };
  const quiet = (what) => (e) => { console.error(`agent ${what}`, e.message); return null; };
  const [only] = books;
  const isbn = books.length === 1 && toIsbn13(only.isbn13 || only.isbn);
  const [used, fresh] = await Promise.all([
    deps.prices ? deps.prices(user, books).catch(quiet('prices')) : null,
    isbn && deps.newPrice ? deps.newPrice(isbn).catch(quiet('newPrice')) : null,
  ]);
  const sold = books.length === 1 ? soldLink(countryFor(user), { ...only, author: cleanAuthor(only.author) }) : '';
  const price = (b, i) => (used?.[i] ? say(lang, '{title}: second-hand copies are listed for about {price} ({source}).', { title: short(b.title), price: range(used[i], lang), source: used[i].source })
    : say(lang, "{title}: I couldn't find a second-hand price I trust.", { title: short(b.title) }));
  const lines = books.map((b, i) => `${books.length > 1 ? `${i + 1}. ` : '💰 '}${price(b, i)}`);
  const reply = line(
    [lines.join('\n'), fresh && say(lang, 'New, it costs about {price}.', { price: amount(fresh, 'USD', lang) })].filter(Boolean).join(' '),
    used?.some(Boolean) && say(lang, "That's a rough guide from a web search. It's what sellers ask, and copies often go for less."),
    sold && say(lang, 'What copies really sold for on eBay: {url}', { url: sold }),
  );
  return { kind: 'price', state: remember(state, `${words || 'What is it worth?'} (${books.map((b) => short(b.title)).join('; ')})`, reply, at), replies: [reply] };
}

// Someone they know, or a reader nearby, comes before a shop.
async function findCopies(user, books, deps, state) {
  const { lang } = user;
  const buy = (b) => say(lang, 'You can also buy a copy: {url}', { url: amazonLink(b.title, cleanAuthor(b.author)) });
  if (!deps.findBooks) return { kind: 'find_none', state, replies: [books.slice(0, 3).map(buy).join('\n')] };
  if (books.length === 1) {
    const [b] = books;
    const out = await handleFind(user, { title: short(b.title), author: cleanAuthor(b.author) }, deps, state);
    if (out.kind === 'find_free') return out;
    return { ...out, ...(out.kind === 'find_none' && { idea: short(b.title) }), replies: [...out.replies.slice(0, -1), line(out.replies.at(-1), buy(b))] };
  }
  const found = await Promise.all(books.map(async (b) => {
    const { mine = [] } = await deps.findBooks(user, { title: short(b.title), author: cleanAuthor(b.author) });
    return mine.find((o) => o.status === 'available');
  }));
  const free = found.filter(Boolean);
  const none = books.filter((_, i) => !found[i]).map((b) => short(b.title));
  return {
    kind: free.length ? 'find_free' : 'find_none',
    state: { ...state, offer: free.length ? { kind: 'borrow', options: free, browse: true } : null },
    replies: [line(
      free.length > 0 && [say(lang, '📚 These you can borrow:'), ...free.map((o, i) => `${i + 1}. ${short(o.title)}, ${who(o, lang)}`), say(lang, "Reply with a number and I'll ask to borrow it.")].join('\n'),
      depositLine(lang, free),
      none.length > 0 && say(lang, 'Nobody you know has these yet: {titles}. Ask me where to buy any of them.', { titles: none.join(', ') }),
    )],
  };
}
