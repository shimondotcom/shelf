// A photo of a book isn't always one for their shelf (Shimon, 31 December 2026: "maybe they want to
// know, what are prices for the book ... or where they can get a copy of it"). What someone writes with
// a photo comes first: Dewey answers that, adds nothing, and then asks whether the book is theirs.
// A newcomer's very first photo, of one book and without words, gets a question too. Photos of
// several books, and those of people who use Shelf already, are added right away as before.
//
//   state.photo_ask -> { books, at, ask, want, last }: the books on their last photo.
//     ask: 'yes' (are they yours?), 'which' (shelf, or know more?) or '' (nothing was asked).
//     want: what they wanted to know, because the photos of an album come one by one and only one has the words.
//     last: it's the last thing he said, so a plain yes is about it.
//
// deps:
//   prices(user, books) -> [{ low, high, currency, source } | null], from a web search (prices.js)
//   newPrice(isbn)      -> what it costs new, in dollars, or null
import { chatsLeft, handleChat, remember } from './chat.js';
import { cleanAuthor, findOnShelf, handleConfirmation, lookupAll, titlesAgree } from './conversation.js';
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
  return { books, found, unreadable, sure: found.length === 1 && found[0].confidence === 'high' && !results[0]?.doubtful, image: images.length === 1 && found.length === 1 ? picture : null };
}
// The photo is gone once they answer, so its cover is cut out now, when no catalogue has one.
async function withCover(user, books, image, deps) {
  if (books.length !== 1 || !image || !deps.coverFor) return books;
  const [b] = books;
  if (b.cover_image && !await deps.blankCover?.(b.cover_image)) return books;
  return [{ ...b, cover_image: await deps.coverFor(user, b, image) || undefined }];
}

const yours = (lang, count) => (count === 1 ? say(lang, 'Is this one yours? Want it on your shelf?')
  : say(lang, 'Are these yours? Want them on your shelf? Reply yes, or tell me which ones (like "1, 3").'));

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
  // Looking for a copy, he has a question of his own ("Want me to ask to borrow it?"), so this is only a line.
  const ask = !news.length || want === 'copy' ? '' : 'yes';
  const last = !news.length ? '' : ask ? yours(lang, news.length)
    : say(lang, news.length === 1 ? 'If it\'s your own copy, text "it\'s mine" and I\'ll put it on your shelf.' : 'If they\'re your own copies, text "they\'re mine" and I\'ll put them on your shelf.');
  return {
    ...out,
    state: { ...out.state, pending: [], photo_ask: { books: news.length ? news : books, at, ask: news.length ? ask || 'mine' : '', want } },
    replies: [...out.replies.slice(0, -1), line(out.replies.at(-1), last)],
  };
}

// Someone new sends one book without a word. Null when it isn't clearly one book: then it's added
// or asked about like any other.
export async function askFirst(user, images, deps, state) {
  const { lang } = user;
  if (deps.existingBooks && (await deps.existingBooks(user)).length) return null;
  const seen = await readBooks(user, images, deps);
  if (seen.many || seen.unreadable || seen.books.length !== 1 || !seen.sure) return null;
  const books = await withCover(user, seen.books, seen.image, deps);
  return {
    kind: 'photo_ask',
    state: { ...state, pending: [], photo_ask: { books, at: now(deps).getTime(), ask: 'which' } },
    replies: [[say(lang, "That's {book}. What would you like?", { book: named(books[0], lang) }),
      `1. ${say(lang, 'Put it on my shelf')}`, `2. ${say(lang, 'Tell me more about it')}`,
      `3. ${say(lang, "Tell me what it's worth")}`].join('\n')],
  };
}

// said: in English (words.js) where he knows the words. -> { add: [books] } | { no } | { want } | null
const MINE = /^(?:(?:yes|yeah|ok|okay),? )?(?:it'?s|it is|this is|this one is|they'?re|they are|these are|all) (?:all )?mine[.! ]*$|^(?:(?:זה|הוא|הם|הספר|זה הספר|אלה) )?(?:שלי|שלנו)[.! ]*$|^(?:please )?(?:add|put) (?:it|them|this|these)(?: all)?(?: (?:to|on) (?:my |the )?(?:shelf|library))?(?:,? please)?[.! ]*$/i;
export function readPhotoAsk(said, written, state, at) {
  const shown = waitingPhoto(state, at);
  if (!shown?.ask) return null;
  const t = String(said || '').trim().replace(/[’‘]/g, "'");
  if (MINE.test(t)) return { add: shown.books };
  if (shown.last === false || !t) return null;
  if (shown.ask === 'which') {
    if (/^(?:#?1|yes|yeah|sure|ok|okay|כן)[.! ]*$/i.test(t) || /^(?:(?:put|add)\b.*)?\b(?:my )?shelf[.! ]*$/i.test(t) || /^(?:על|ל)?המדף(?: שלי)?[.! ]*$/.test(t)) return { add: shown.books };
    if (/^(?:#?2|more|(?:tell me|know|to know) more(?: about it)?)[.! ]*$|^(?:עוד|לדעת עוד|ספר לי עוד)[.! ]*$/i.test(t)) return { want: 'about' };
    if (/^#?3[.! ]*$/.test(t)) return { want: 'price' };
    return NO.test(t) ? { no: true } : null;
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
  if (answer.want) {
    const out = await answerAbout(user, shown.books, answer.want, words, deps, state);
    return { ...out, state: { ...out.state, photo_ask: { ...shown, ask: 'yes', last: true, at: now(deps).getTime() } }, replies: [...out.replies.slice(0, -1), line(out.replies.at(-1), yours(lang, shown.books.length))] };
  }
  const out = await handleConfirmation(user, 'yes', deps, { ...state, pending: answer.add.map((b) => ({ guess: { title: b.title, author: b.author }, match: b })), recent_dupes: [] });
  return { ...out, kind: 'photo_add', state: { ...out.state, photo_ask: { ...shown, ask: '' } } };
}

// A price, a copy or the book itself, also for a book they only name.
export async function answerAbout(user, books, want, words, deps, state) {
  if (want === 'price') return tellPrices(user, books, words, deps, state);
  if (want === 'copy') return findCopies(user, books, deps, state);
  const titles = books.map((b) => `${short(b.title)}${b.author ? ` by ${cleanAuthor(b.author)}` : ''}`).join('; ');
  const out = deps.converse ? await handleChat(user, words ? `${words}\n(${books.length === 1 ? 'The book in my photo' : 'The books in my photo'}: ${titles})` : `Tell me more about this book: ${titles}`, deps, state) : null;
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
