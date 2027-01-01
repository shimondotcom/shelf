// The photo-to-library conversation, independent of the messaging channel.
//
//   handleMessage({ user, text, images, audio, isNew }, deps) -> { replies: (string | { text, image })[] }
//
// A photo goes through: vision model (titles, and ISBNs when the backs are showing)
// -> catalogue lookup (ISBNdb) -> then each book is one of:
//   - matched and sure: added with full details (unless they asked something about it: photoAsk.js)
//   - read clearly but not in the catalogue: added anyway, with a crop of the photo as
//     its cover, flagged needs_isbn; a later photo of its back fills in the details
//   - already on the shelf: skipped (or, if it was flagged needs_isbn, filled in)
//   - on a photo of a whole shelf: nothing is added before they answer the list (shelfPhoto.js)
//   - unsure: listed briefly for the person to sort out in their own words, typed or
//     as a voice note ("yes", "skip 2", "the second one is Pirkei Avot by Steinsaltz")
//
// deps:
//   identify(image)                 -> { books: [{ title, author, isbn, visible_text, confidence, box }], unreadable_count }
//   lookup(queries, user)           -> [{ found, title, author, isbn13, ... }]   (bulkLookupBooks shape)
//   lookupIsbn(isbns, user)         -> optional; [{ found, ... }] exact lookups by ISBN
//   addBooks(user, books)           -> { added: [book], failed: [book] }
//   cropCover(image, box, user)     -> optional; public URL of that book cut out of the photo
//   coverFor(user, book, image)     -> optional; a cover for a book without one, or '' (covers.js). image: only a photo of just that book
//   setCover(id, url)               -> optional; saves it for a book on their shelf
//   photoCover(user, image)         -> optional; the front cover cut out of a photo of one book, or ''; he asks for one when there's none (coverAsk.js)
//   coversAsked(ids)                -> optional; notes that he asked for the covers of these books
//   blankCover(url)                 -> optional; is it the catalogue's "cover not available" picture
//   updateBook(id, details, user)   -> optional; fill in a needs_isbn book
//   fixBook(id, details)            -> optional; it was really another book (shelfPhoto.js)
//   existingBooks(user)             -> optional; [{ id, title, author, isbn, needs_isbn }] already on their shelf
//   interpret(text, pending, dupes) -> optional; LLM reading of a free-form reply (see interpret.js)
//   readShelf(text, books, added)   -> optional; LLM reading of an answer to the list of a whole shelf
//   readFix(text, fix)              -> optional; LLM reading of an answer about books he got wrong (bookFix.js)
//   transcribe(audio)               -> optional; voice note -> text
//   loadState(user) / saveState(user, state)
//   shelfUrl(user)                  -> link to their shelf on the web
//   signInLink(user, next?)         -> optional; one-tap sign-in link, sent when they text "link"
//   depositState, askDeposit        -> optional; deposits for lending to strangers (see deposit.js)
//   myBooks, borrowedBooks, shelfTotals -> optional; questions about their own books and Shelf (see about.js)
//   openRequests, contacts, doTask -> optional; loans and changes to their shelf (see tasks.js)
//   openHandovers, arrange, pickedUp, forgetPlace -> optional; how an approved book changes hands (see handover.js)
//   reading, saveReading, findEdition -> optional; what page they're on in a book (see reading.js)
//   nearby, setArea, myArea         -> optional; who has books near them (see near.js)
//   stillWaiting(user)              -> optional; true for someone on the waitlist (inviteOnly.ts)
//   explain(text, lang)             -> optional; how Shelf works (explain.js), or null
//   prices, newPrice                -> optional; what a book is worth (photoAsk.js)
//   suggestable, pickNext           -> optional; a book to borrow for someone who just added theirs (suggest.js)
//   usePhotoScans(user, count)      -> optional; { ok, limit } daily fair-use check before reading photos
//   record(user, { kind, text, … }) -> optional; keeps the message and the answer (learn.js)

import { parseConfirmation } from './parse.js';
import { askedFor, handleFind, readOffer, handleOffer, rejectsGuess } from './find.js';
import { handleDeposit } from './deposit.js';
import { TOPICS, maybeAbout, handleAbout } from './about.js';
import { readAnswer } from '../shared/requestAnswers.js';
import { personName } from '../shared/isbndb.js';
import { SHARING, aboutSharing, startSharing } from './shareShelf.js';
import { NO, TASKS, takeBack, startTask, readTask, answerTask, canRedate, redate, byTitle, sameName } from './tasks.js';
import { readTakeBack } from './takeBack.js';
import { rejoined } from './leaveGroup.js';
import { distance } from './spines.js';
import { answerShelf, changeAdded, handleShelfPhoto, shelfAfter, shelfAnswer, waitingShelf } from './shelfPhoto.js';
import { answerRate, readRate } from './rate.js';
import { answerHand, cancelIfNotCollected, forgetPlace, gotBook, handButton, handleHandButton, isSpot, nothingToHandOver, readHand, remindPickup, saysAll, spotPhoto, startHandover, wantsSpot } from './handover.js';
import { answerKnow, handleKnowButton, knowButton, readKnow } from './know.js';
import { READING, OPENER, greetAgain, readReading, handleReading, readingPhoto, handleReadingPhoto } from './reading.js';
import { SITE_GREETINGS } from '../../src/lib/dewey.js';
import { readCommand, readGroupInvite, handleCommand, inviteNudge, waitlistReply } from './invite.js';
import { WISHES, handleWish } from './wishes.js';
import { handleStickerPhoto, handleStreet, readSticker, readStreet, waitingStreet } from './street.js';
import { KNOWS_NOBODY, answerNearAsk, changeNearby, mapWelcome, newHere, nearAgain, nearNudge, readNearAsk, readersNearby, withMap } from './strangers.js';
import { AREA, NEAR_ME, forgetArea, handleArea, handleNearby, readArea } from './near.js';
import { handleRecommend } from './recommend.js';
import { handlePopular } from './popular.js';
import { reaction, thanksReaction } from './react.js';
import { warm } from './cheer.js';
import { noBooks, saysNoBooks, sendHeld, waitingShare } from './shareFirst.js';
import { LEND_ASK, askWhileWaiting, askingTitle, handleAdd, listTip, readTitle, stillAsking, saidListTip } from './addBook.js';
import { askExpected, askTaste, changesSubject, complains, missedIt, newSubject, noteExpected } from './feedback.js';
import { handleIdea } from './ideas.js';
import { WEEKLY_LIST, missedLine } from './newBooks.js';
import { handleChat } from './chat.js';
import { answerForget, askForget, readForget } from './memory.js';
import { longBreak, noteTurn, readQuote, talkSoFar } from './talk.js';
import { forAdults, saysAdult, saysUnderage, sorryAdult } from './age.js';
import { isAdult, notHere } from './persona.js';
import { afterPhoto, answerFix, readFix, waitingFix } from './bookFix.js';
import { addAfter, addingNow, albumWant, answerAbout, answerPhoto, askFirst, handlePhotoAsk, isPhotoAdd, meantBooks, nextInRow, photoTitles, readPhotoAsk, retitle, shownBooks, waitingPhoto, wantOf } from './photoAsk.js';
import { askForCovers, handleCoverPhoto, notCut, waitingCovers } from './coverAsk.js';
import { borrowNudge, suggested } from './suggest.js';
import { validIsbn, toIsbn13 } from './isbn.js';

// Shared share of two [l, t, r, b] boxes, relative to the smaller one.
function overlap(a, b) {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const area = (x) => Math.max(1e-6, (x[2] - x[0]) * (x[3] - x[1]));
  return (w * h) / Math.min(area(a), area(b));
}

export { validIsbn };
import { say, sayN, joinTwo, chooseLang, currentLang, detectLang, SLASH } from './lang.js';
import { toEnglish } from './words.js';
import { LANGS, languageReply, readLanguage } from './language.js';
import { backOf, handleBackPhoto, handleIsbn, nameIsbn, onlyIsbn, readIsbn, untitled, whichBook } from './isbnTalk.js';
import { readJoinCode } from '../shared/invites.js';
import { readLoanCode } from '../shared/loanLinks.js';
import { confirmLoan } from './loanLink.js';

const MAX_LISTED = 12;

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
const decode = (s) => String(s || '').replace(/&(amp|quot|#39|apos|lt|gt|nbsp);/g, (m) => ENTITIES[m]).trim();
// Catalogue authors as a person would write them: "Gladwell, Malcolm" and "Henry Kissinger
// (Author)" become plain names, and only the first of several is kept.
export function cleanAuthor(author) {
  const first = personName(decode(author).split(';')[0].replace(/\((?:author|editor|translator|illustrator)s?\)/gi, '').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').trim());
  const m = first.match(/^([^,]+), ([^,]+)$/);
  return m && !/\s(?:and|&)\s/.test(first) && !m[1].includes(' ') && m[2].split(' ').length <= 2 && !/^(?:jr|sr|ph\.?d|md)\.?$/i.test(m[2]) ? `${m[2]} ${m[1]}` : first;
}
const NO_AUTHOR = /^(not stated|unknown|n\/?a|none|various|anonymous)$/i;
// ISBNdb data is messy: HTML entities in titles, "Not Stated" as an author.
export function tidy(b) {
  if (!b) return b;
  const author = decode(b.author);
  return { ...b, title: decode(b.title), author: NO_AUTHOR.test(author) ? '' : author };
}

export const norm = (s) => decode(s).toLowerCase().split(':')[0].replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

// Does the catalogue match plausibly name the same book the model read?
export function titlesAgree(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const tx = new Set(x.split(' ').filter((w) => w.length > 2));
  const ty = y.split(' ').filter((w) => w.length > 2);
  if (!tx.size || !ty.length) return false;
  const shared = ty.filter((w) => tx.has(w)).length;
  return shared / Math.max(tx.size, ty.length) >= 0.6;
}

// "Tales 2", "Tales, Vol. II" and "Tales" are three books of a set, not one. Only the main title
// counts, because subtitles say things like "Book Two of the Trilogy"; no number is volume 1.
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
function volumeOf(title) {
  const main = norm(title);
  const m = main.match(/(?<!\p{L})(?:vol|volume|part|tome|tomo|band|חלק|כרך) (\d{1,2}|[ivx]+)(?=\s|$)/u) || main.match(/ (\d{1,2})$/);
  return m ? String(ROMAN.indexOf(m[1]) + 1 || Number(m[1]) || m[1]) : '';
}
export function otherVolume(a, b) {
  const [x, y] = [volumeOf(a), volumeOf(b)];
  if ((x || '1') === (y || '1')) return false;
  const said = (v, title) => v && norm(title).split(' ').includes(v); // "Apollo 13" and "Apollo 13 The Untold Story"
  return !said(x, b) && !said(y, a);
}

// Of the books a title search found, the one that is really the book in the photo: the
// right author first (many books share a title), then a printed copy in the right language
// (searches also bring audiobooks, translations and boxed sets), then the closest title and
// one with a cover. `doubtful` when it could still be another book. Null when none has the title. found: { title, author, ..., matches } in the bulkLookupBooks shape.
const plainWords = (s) => fullNorm(String(s || '').normalize('NFKD').replace(/\p{M}/gu, '')).split(' ').filter(Boolean);
const latin = (s) => /\p{Script=Latin}/u.test(s || '');
export function sameAuthor(a, b) {
  const theirs = plainWords(cleanAuthor(b));
  const names = String(a || '').split(/[,;&]|\band\b/i).map((n) => plainWords(n).at(-1)).filter(Boolean);
  if (!names.length || !theirs.length || latin(a) !== latin(b)) return null; // can't tell
  return names.some((n) => theirs.includes(n));
}
const LANGUAGE = { en: 'eng', he: 'heb', iw: 'heb', ar: 'ara', es: 'spa', fr: 'fra', fre: 'fra', de: 'deu', ger: 'deu', hi: 'hin', pt: 'por', zh: 'zho', chi: 'zho', ru: 'rus', it: 'ita', nl: 'nld', dut: 'nld' };
const languageCode = (s) => { const c = String(s || '').toLowerCase().split(/[-_]/)[0]; return LANGUAGE[c] || c; };
const NOT_PRINTED = /audio|cassette|\bcd\b|mp3/i;
const SET = /\b(?:box(?:ed)? ?set|collection set|\d+ books?)\b/i;
export function pickMatch(guess, found) {
  if (!found?.found) return null;
  const mine = plainWords(guess.title);
  const scored = [found, ...(found.matches || [])].map(tidy).filter((b) => !onlyIsbn(b.title) && titlesAgree(guess.title, b.title) && !otherVolume(guess.title, b.title)).map((b) => {
    const theirs = plainWords(b.title);
    const read = mine.filter((w) => theirs.includes(w)).length / mine.length;
    // "Quiet: The Power of Introverts" is Quiet, more than "Quiet Journal" is.
    const whole = plainWords(String(b.title).split(':')[0]).join(' ') === mine.join(' ');
    const extra = whole ? 1 : theirs.filter((w) => mine.includes(w)).length / theirs.length;
    const author = sameAuthor(guess.author, b.author);
    const [wanted, got] = [guess.language, b.language].map(languageCode);
    const set = SET.test(b.title) && !SET.test(guess.title);
    const score = (author ? 4 : author === null ? 2 : 0) + read * 2 + extra + (b.cover_image ? 0.5 : 0) + (/^(?:paperback|hardcover|mass market paperback)$/i.test(b.binding || '') ? 0.3 : 0)
      + (!wanted || !got ? 0 : wanted === got ? 0.3 : -1.5) - (NOT_PRINTED.test(b.binding || '') ? 1.5 : 0) - (/e-?book|kindle|spiral/i.test(b.binding || '') ? 0.4 : 0) - (set ? 2 : 0);
    // Not the title we read, or our title somewhere inside another (a set, a guide to it).
    const other = (read < 0.6 && extra < 1) || (extra < 0.5 && !fullNorm(b.title).startsWith(fullNorm(guess.title)));
    return { b, score, doubtful: author === false || other || set };
  }).sort((x, y) => y.score - x.score);
  if (!scored.length) return null;
  const { matches, ...book } = scored[0].b;
  return { ...book, found: true, doubtful: scored[0].doubtful };
}

const digits = (s) => String(s || '').replace(/[^0-9X]/gi, '').toUpperCase();
const lastName = (a) => norm(a).split(' ').pop() || '';

// "The Garden of Peace" is "The Garden of Peace The Real Man's Guide to Marriage":
// catalogues glue subtitles on without a colon. Same title, or one starts with the
// other and the shorter has at least three words.
const fullNorm = (s) => decode(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
function sameTitle(a, b) {
  if (norm(a) && norm(a) === norm(b)) return true;
  const prefix = (p, q) => {
    const [x, y] = [p, q].sort((m, n) => m.length - n.length);
    return !!x && x.split(' ').length >= 3 && (y === x || y.startsWith(`${x} `));
  };
  return prefix(fullNorm(a), fullNorm(b)) || prefix(norm(a), fullNorm(b)) || prefix(fullNorm(a), norm(b));
}

// "The Hirsch Pirkei Avos" is "Pirkei Avot" by Hirsch: the same words by the same author, give or
// take a letter in the longer ones, the author's name and "the". Numbers must be the same.
function respelled(a, b) {
  const name = lastName(a.author);
  if (!name || name !== lastName(b.author)) return false;
  const words = (t) => norm(t).split(' ').filter((w) => w && w !== name && !/^(the|an?)$/.test(w));
  const [x, y] = [words(a.title), words(b.title)];
  return x.length > 0 && x.length === y.length
    && x.every((w, i) => w === y[i] || (Math.min(w.length, y[i].length) > 3 && !/\d/.test(w + y[i]) && distance(w, y[i]) === 1));
}

// The book on the person's shelf that this one is, if any: same ISBN, or the same
// title (ignoring subtitles, and spelled a little differently) with no conflicting author, and
// not another volume of its set.
export function findOnShelf(book, existing) {
  const isbns = [book.isbn13, book.isbn10, book.isbn].map(toIsbn13).filter(Boolean);
  return existing.find((e) => {
    if (isbns.length && isbns.includes(toIsbn13(e.isbn))) return true;
    if (otherVolume(e.title, book.title)) return false;
    if (!sameTitle(e.title, book.title)) return respelled(e, book);
    return !e.author || !book.author || lastName(e.author) === lastName(book.author);
  }) || null;
}
export const isOnShelf = (book, existing) => !!findOnShelf(book, existing);

const key = (b) => {
  const isbn = toIsbn13(b.isbn13) || toIsbn13(b.isbn10) || toIsbn13(b.isbn) || '';
  return isbn ? isbn : `${norm(b.title)}|${lastName(b.author)}`;
};
const list = (books, lang) => {
  const shown = books.slice(0, MAX_LISTED).map((b) => b.title);
  const more = books.length - shown.length;
  return more > 0 ? say(lang, '{titles} and {count} more', { titles: shown.join(', '), count: more }) : shown.join(', ');
};

// "Sefer Chofetz Chaim Student Size Slipcased Set The Laws of..." -> something readable.
const short = (t) => {
  const main = decode(t).split(/[:(]/)[0].trim();
  return main.length > 45 ? `${main.slice(0, 42).replace(/\s+\S*$/, '')}…` : main;
};

const PLACES = {
  he: { top: 'למעלה', bottom: 'למטה', left: 'משמאל', right: 'מימין', middle: 'באמצע' },
  ar: { top: 'في الأعلى', bottom: 'في الأسفل', left: 'على اليسار', right: 'على اليمين', middle: 'في الوسط' },
  es: { top: 'arriba', bottom: 'abajo', left: 'a la izquierda', right: 'a la derecha', middle: 'en el centro' },
  fr: { top: 'en haut', bottom: 'en bas', left: 'à gauche', right: 'à droite', middle: 'au milieu' },
  de: { top: 'oben', bottom: 'unten', left: 'links', right: 'rechts', middle: 'in der Mitte' },
  hi: { top: 'ऊपर', bottom: 'नीचे', left: 'बाईं ओर', right: 'दाईं ओर', middle: 'बीच में' },
  pt: { top: 'em cima', bottom: 'embaixo', left: 'à esquerda', right: 'à direita', middle: 'no meio' },
  zh: { top: '上方', bottom: '下方', left: '左侧', right: '右侧', middle: '中间', join: '' },
};

// Where a book is in the photo, in words: "top left", "in the middle".
export function position(box, lang = 'en') {
  if (!Array.isArray(box) || box.length !== 4) return '';
  const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2;
  const col = x < 0.36 ? 'left' : x > 0.64 ? 'right' : '';
  const row = y < 0.36 ? 'top' : y > 0.64 ? 'bottom' : '';
  const w = PLACES[lang];
  if (w) return [w[row], w[col]].filter(Boolean).join(w.join ?? ' ') || w.middle;
  if (row && col) return `at ${row} ${col}`;
  if (row) return `at the ${row}`;
  if (col) return `on the ${col}`;
  return 'in the middle';
}

// "the blue hardcover at top left", so they know which physical book we mean.
export function describeBook(guess, alone = false, lang = 'en') {
  // The photo reader describes books in English, so other languages only say where.
  const looks = lang !== 'en' ? '' : decode(guess?.looks).replace(/^(an?|the)\s+/i, '');
  const where = alone ? '' : position(guess?.box, lang);
  if (!looks && !where) return '';
  const vars = { looks: looks || say(lang, 'book'), where };
  return where ? say(lang, 'the {looks} {where}', vars) : say(lang, 'the {looks}', vars);
}

const named = (b, lang) => `${short(b.title)}${b.author ? ` ${say(lang, 'by')} ${cleanAuthor(b.author)}` : ''}`;

// The question about books we aren't sure of. Each one is described by how it looks
// and where it is, with a cut-out of it when we have one. Returns messages: strings,
// or { text, image } for a message with a picture.
function describePending(pending, lang) {
  const what = (p) => named(p.match || { title: p.guess.title || p.guess.visible_text, author: p.guess.author }, lang);
  if (pending.length === 1) {
    const p = pending[0];
    const which = p.where ? say(lang, '{where} looks like {what}. Should I add it to your shelf?', { where: `${p.where[0].toUpperCase()}${p.where.slice(1)}`, what: what(p) }) : say(lang, 'That looks like {what}. Should I add it to your shelf?', { what: what(p) });
    const text = `${which}\n${say(lang, 'Reply yes to add it, no to skip it, or tell me the right title.')}`;
    return [p.thumb ? { text, image: p.thumb } : text];
  }
  const items = pending.map((p, i) => {
    const text = `${i + 1}. ${p.where ? `${p.where[0].toUpperCase()}${p.where.slice(1)}: ` : ''}${what(p)}?`;
    return p.thumb ? { text, image: p.thumb } : text;
  });
  const intro = say(lang, "I'm not sure about {count} books:", { count: pending.length });
  const outro = say(lang, 'Reply yes to add them all, or tell me which are wrong (like "2 no" or "1 is Pirkei Avot").');
  if (items.every((m) => typeof m === 'string')) return [[intro, ...items, outro].join('\n')];
  return [intro, ...items, outro];
}

// Text parts, then the pending question: one message when it's all text.
export function compose(parts, pending, lang) {
  const q = pending.length ? describePending(pending, lang) : [];
  const text = parts.filter(Boolean).join('\n\n');
  if (q.length && typeof q[0] === 'string') return [[text, q[0]].filter(Boolean).join('\n\n'), ...q.slice(1)];
  return [text, ...q].filter(Boolean);
}

// How many books they have now: "📚 You have 21 books on your shelf."
export const shelfCount = (lang, count) => sayN(lang, count, '📚 You have {count} book on your shelf.', '📚 You have {count} books on your shelf.');

// Adds a line to the last reply, so one event stays one message.
function addLine(replies, line) {
  const last = replies.at(-1);
  return [...replies.slice(0, -1), typeof last === 'string' ? `${last}\n\n${line}` : { ...last, text: `${last.text}\n\n${line}` }];
}

const asksSomething = (last) => typeof last === 'object' && !!last?.template || /[?？؟]\s*$/.test(typeof last === 'string' ? last : last?.text || '');

// The same before a question he ends with, so that it stays the last thing he says.
function addNews(replies, line) {
  if (!asksSomething(replies.at(-1))) return addLine(replies, line);
  const [first, ...rest] = replies;
  return typeof first === 'string' ? [`${line}\n\n${first}`, ...rest] : first.template ? [line, ...replies] : [{ ...first, text: `${line}\n\n${first.text}` }, ...rest];
}

// A book for them to borrow, after the ones they added (suggest.js). Someone who was asked whether to put
// their shelf on the map, and told to start with a photo, hears about that first.
const suggestOne = (user, added, deps, state) => (state.map_offered && !state.near_asked ? null : borrowNudge(user, added, deps, state, now(deps)));

// New books the weekly message couldn't tell them about go under an answer that leaves room for
// it: not a question, a complaint, a secret or a message with buttons. Else the next answer.
const NO_ROOM = ['shelf_photo', 'complaint', 'expected', 'adult', 'forget', 'forgot', 'link', 'error'];
async function addMissed(out, kind, user, deps) {
  try {
    const last = out.replies.at(-1);
    const words = typeof last === 'string' ? last : last?.template ? '' : last?.text;
    const asks = kind !== 'hello' && /[?？؟]/.test(words);
    const waiting = ['pending', 'area_ask', 'near_ask', 'lend_ask', 'task', 'forget', 'awaiting_title', 'isbn_ask', 'naming_group', 'starting_group', 'deposit_pick'].some((k) => (Array.isArray(out.state[k]) ? out.state[k].length : out.state[k]));
    if (kind !== 'books' && (!words || asks || waiting || out.hush || NO_ROOM.includes(kind) || words.includes('/join/') || words.length > 700)) return out.replies;
    const books = await deps.missedBooks(user);
    if (!books) return out.replies;
    await deps.toldMissed(user);
    if (kind === 'books') return out.replies; // they're looking at them
    if (deps.record) await deps.record(user, { kind: 'missed_books' });
    return addLine(out.replies, missedLine(books, user.lang));
  } catch (e) {
    console.error('agent missed books', e.message);
    return out.replies;
  }
}

export async function lookupAll(guesses, user, deps) {
  const results = new Array(guesses.length).fill(null);
  const byIsbn = deps.lookupIsbn ? guesses.map((g, i) => [i, validIsbn(g.isbn)]).filter(([, isbn]) => isbn) : [];
  if (byIsbn.length) {
    const found = await deps.lookupIsbn(byIsbn.map(([, isbn]) => isbn), user);
    byIsbn.forEach(([i], j) => { if (found[j]?.found) results[i] = { ...tidy(found[j]), via: 'isbn' }; });
  }
  const rest = guesses.map((g, i) => [i, g]).filter(([i, g]) => !results[i] && !untitled(g));
  if (rest.length) {
    const found = await deps.lookup(rest.map(([, g]) => ({ title: g.title, author: g.author })), user);
    rest.forEach(([i, g], j) => {
      const match = pickMatch(g, found[j]);
      if (match) results[i] = { ...match, via: 'title' };
    });
  }
  return results;
}

const LENDING = /\b(?:lend|lent|lending|loan|loaned|loaning|gave|giving|borrow|borrows|borrowed|borrowing)\b|השאל|משאיל|נתתי|נותן|נותנת/i;
// One front cover that fills most of the photo.
export const fills = ({ side, title, box }) => side === 'front' && !!title && !!box && (box[2] - box[0]) * (box[3] - box[1]) > 0.35;

export async function handlePhoto(user, images, deps, state) {
  const lang = user.lang;
  const found = [];
  let unreadable = 0;
  const prepared = [];
  const seenAll = [];
  for (const [imageIndex, image] of images.entries()) {
    const r = await deps.identify(image);
    seenAll.push(r);
    prepared[imageIndex] = r.image || image; // full-resolution JPEG, for cropping covers
    found.push(...r.books.map((b) => ({ ...b, imageIndex })));
    // One front that fills the photo: whatever else is in it (a shoe, a table) isn't a book they mean.
    unreadable += r.books.length === 1 && fills(r.books[0]) ? 0 : r.unreadable_count;
  }
  if (seenAll.some((r) => r.shelf)) return handleShelfPhoto(user, seenAll, deps, state);
  if (found.length === 0) {
    return {
      state,
      replies: [{ text: say(lang, "I couldn't read any books in that photo. Try a bit closer, in good light, with the titles or the barcodes on the backs showing."), image: PHOTO_EXAMPLE }],
    };
  }

  const results = await lookupAll(found, user, deps);
  const existing = deps.existingBooks ? await deps.existingBooks(user) : [];
  const seen = new Set();
  const sure = [];
  const clear = []; // read clearly, not in the catalogue
  const unsure = []; // a plausible catalogue match to confirm
  const unknown = []; // couldn't identify at all
  const dupes = [];
  const completed = []; // needs_isbn books we can now fill in
  const theirs = []; // the books in the photo that were on their shelf already
  const confirmed = []; // of those, the ones whose guessed ISBN this photo shows to be right
  found.forEach((guess, i) => {
    let match = results[i];
    // The ISBN printed on their copy wins over that of the edition a title search found.
    if (match?.via === 'title' && toIsbn13(guess.isbn)) match = { ...match, isbn13: toIsbn13(guess.isbn), isbn10: '' };
    const book = match || guess;
    const k = key(book);
    if (seen.has(k)) return; // the same book twice in one photo
    seen.add(k);
    const mine = findOnShelf(book, existing) || (match && findOnShelf(guess, existing));
    if (mine) {
      theirs.push(mine);
      if (mine.needs_isbn && !match && toIsbn13(guess.isbn) && deps.updateBook) confirmed.push({ id: mine.id, details: { title: mine.title, isbn13: toIsbn13(guess.isbn) } });
      else if (mine.needs_isbn && match && deps.updateBook) completed.push({ id: mine.id, details: match });
      else dupes.push(tidy(untitled(book) ? { ...book, title: mine.title } : book));
    } else if (match && (match.via === 'isbn' || (guess.confidence === 'high' && !match.doubtful))) sure.push(match);
    else if (!match && guess.confidence === 'high' && !untitled(guess)) clear.push(guess);
    else if (match) unsure.push({ guess, match });
    else unknown.push(guess);
  });

  // An unidentified entry on top of a book we did identify is that same book (a blurb,
  // or a box the model drew twice): don't count it again.
  const placed = found.filter((g) => g.box && !unknown.includes(g));
  for (let i = unknown.length - 1; i >= 0; i--) {
    const u = unknown[i];
    if (u.box && placed.some((g) => g.imageIndex === u.imageIndex && overlap(g.box, u.box) > 0.3)) unknown.splice(i, 1);
  }

  // Books whose ISBN we read, but no catalogue knows it and we can't see a title.
  const bare = unknown.filter((g) => untitled(g) && toIsbn13(g.isbn)).map((g) => toIsbn13(g.isbn));
  for (let i = unknown.length - 1; i >= 0; i--) if (bare.includes(toIsbn13(unknown[i].isbn)) && untitled(unknown[i])) unknown.splice(i, 1);

  // Books we can read but the catalogue doesn't know: keep them.
  const homemade = clear.map((g) => ({ title: g.title, author: g.author, ...(toIsbn13(g.isbn) ? { isbn13: toIsbn13(g.isbn) } : { needs_isbn: true }) }));

  // A cover for those without one, from the photo when it's of a single book.
  const only = found.length === 1 && images.length === 1 && !unreadable ? prepared[0] : null;
  const covered = [];
  let uncut = null; // the book whose front they sent, when its cover couldn't be cut out
  if (deps.coverFor) {
    await Promise.all([...sure, ...homemade].map(async (b) => { if (!b.cover_image || await deps.blankCover?.(b.cover_image)) b.cover_image = await deps.coverFor(user, b, only) || undefined; }));
    const mine = only && theirs[0];
    if (mine && !mine.cover_image && deps.setCover) {
      const url = await deps.coverFor(user, mine, only);
      if (url) { await deps.setCover(mine.id, url); covered.push(mine); } else if (fills(found[0])) uncut = mine;
    }
  }

  const { added, failed } = sure.length || homemade.length ? await deps.addBooks(user, [...sure, ...homemade]) : { added: [], failed: [] };
  const filled = [];
  for (const c of completed) {
    try { await deps.updateBook(c.id, c.details, user); filled.push(c.details); } catch (e) { console.error('agent updateBook', e.message); }
  }
  const known = [];
  for (const c of confirmed) {
    try { await deps.updateBook(c.id, c.details, user); known.push(c.details); } catch (e) { console.error('agent updateBook', e.message); }
  }
  // A new photo starts a new list: earlier unanswered guesses are dropped.
  // The books we ask about are marked on their photo: numbers for our guesses, * for
  // the ones we couldn't identify, so they know which to answer about or retake.
  const alone = found.length === 1;
  let marked = null;
  const toMark = [...unsure.map((u, i) => ({ g: u.guess, label: String(i + 1), color: '#d97706' })), ...unknown.map((g) => ({ g, label: '*', color: '#dc2626' }))]
    .filter((m) => m.g.box);
  const lone = alone && !unreadable; // one book in the photo: nothing to point out
  if (deps.markPhoto && toMark.length && !lone) {
    const idx = toMark[0].g.imageIndex;
    const marks = toMark.filter((m) => m.g.imageIndex === idx).map((m) => ({ box: m.g.box, label: m.label, color: m.color }));
    marked = await deps.markPhoto(prepared[idx], marks, user).catch((e) => { console.error('agent markPhoto', e.message); return null; });
  }
  for (const [i, u] of unsure.entries()) {
    const look = lone ? '' : describeBook(u.guess, alone, lang);
    u.where = marked && u.guess.box ? `${say(lang, unsure.length === 1 ? 'book {n} in the photo' : 'number {n} in the photo', { n: i + 1 })}${look ? ` (${look})` : ''}` : look;
    if (!marked && !lone && deps.cropCover && u.guess.box && prepared[u.guess.imageIndex]) {
      u.thumb = await deps.cropCover(prepared[u.guess.imageIndex], u.guess.box, user).catch(() => null) || undefined;
    }
    u.guess = { title: u.guess.title, author: u.guess.author, visible_text: u.guess.visible_text };
  }
  const pending = [...unsure, ...failed.map((b) => ({ guess: { title: b.title, author: b.author }, match: b }))];

  const addedFull = added.filter((b) => !b.needs_isbn);
  const addedBare = added.filter((b) => b.needs_isbn);
  const lines = [];
  const titles = (books) => books.map((b) => short(b.title)).join(', ');
  if (addedFull.length === 1) lines.push(warm(lang, say(lang, '✓ Added {titles}.', { titles: titles(addedFull) }), 'added', titles(addedFull)));
  else if (addedFull.length) lines.push(warm(lang, sayN(lang, addedFull.length, '✓ Added {count} book: {titles}.', '✓ Added {count} books: {titles}.', { titles: titles(addedFull) }), 'added_many', titles(addedFull)));
  if (addedBare.length) lines.push(say(lang, '✓ Added {titles} from the photo (no catalogue details yet; a photo of the back fills them in).', { titles: titles(addedBare) }));
  if (filled.length) lines.push(say(lang, '✓ Filled in details for {titles}.', { titles: titles(filled) }));
  for (const b of known) lines.push(say(lang, "✓ Got it, that's the ISBN of {title}.", { title: short(b.title) }));
  if (covered.length) lines.push(say(lang, "✓ {title} was on your shelf without a cover, and I've added the cover now.", { title: short(covered[0].title) }));
  else if (dupes.length === 1 && found.length === 1) lines.push(say(lang, '{title} is already on your shelf.', { title: short(dupes[0].title) }));
  else if (dupes.length) lines.push(say(lang, 'Skipped {count} already on your shelf.', { count: dupes.length }));
  if (uncut) lines.push(notCut(uncut, lang));
  const total = unknown.length + unreadable;
  let unread = null;
  if (total) {
    const starred = marked ? unknown.filter((g) => g.box).length : 0;
    const seenAs = unknown.map((g) => describeBook(g, alone, lang)).filter(Boolean);
    const nBooks = sayN(lang, total, '{count} book', '{count} books');
    let which = seenAs.length === total && total <= 2 ? joinTwo(lang, seenAs) : nBooks;
    if (starred) which = starred === total ? say(lang, starred === 1 ? 'the book marked * in the photo' : 'the books marked * in the photo') : say(lang, "{books} (the ones marked * in the photo, and {count} I couldn't read at all)", { books: nBooks, count: total - starred });
    unread = { count: total, which, lang, at: now(deps) };
    lines.push(say(lang, total === 1 ? "Couldn't identify {which}. A closer photo of the back, sent in HD, would help." : "Couldn't identify {which}. A closer photo of the backs, sent in HD, would help.", { which }));
  }
  // One question at a time: only ask for the title when nothing else is open.
  const askBare = bare.length === 1 && !pending.length && !total;
  const maybe = askBare && !added.length ? backOf(bare[0], deps.addedBefore, state.photo_book, existing, now(deps)) : '';
  if (askBare) lines.push(whichBook(user, bare[0], {}, maybe).replies[0]);
  else if (bare.length) lines.push(sayN(lang, bare.length, "I read an ISBN the book catalogues don't have ({isbns}). Send me a photo of its front cover.", "I read {count} ISBNs the book catalogues don't have ({isbns}). Send me photos of their front covers.", { isbns: bare.join(', ') }));
  // The one book this photo was of, for a photo of its back later (backOf).
  const onIt = [...theirs, ...added];
  const photo_book = onIt.length === 1 && onIt[0].id ? { id: onIt[0].id, title: onIt[0].title, at: now(deps) } : state.photo_book;
  const photo_ask = shownBooks([...onIt, ...unsure.map((u) => u.match)], now(deps));
  // No link to the shelf: WhatsApp turns every link into a big card. Texting "link" gets one.
  const owned = deps.existingBooks ? existing.length + added.length : null;
  if (added.length && !pending.length && owned) lines[0] += ` ${shelfCount(lang, owned)}`;
  const replies = compose([lines.join('\n')], pending, lang);
  if (marked) replies[0] = { text: replies[0], image: marked };
  return { state: { ...(askBare ? whichBook(user, bare[0], state, maybe).state : state), photo_book, photo_ask, pending, recent_dupes: dupes, unread_photo: unread, last_added: justAdded([...addedFull, ...addedBare], deps) }, replies, added: added.length, owned, front: !!only && found[0].side === 'front' };
}

// "Which book couldn't you read?", about their last photo. Null when there was none.
const now = (deps) => (deps.now?.() || new Date()).getTime();
function whichUnread(user, deps, state) {
  const { lang } = user;
  const u = state.unread_photo;
  if (!u || now(deps) - u.at > 24 * 3600000) return null;
  const which = u.lang === lang ? u.which : sayN(lang, u.count, '{count} book', '{count} books');
  return {
    kind: 'unread_book',
    state,
    replies: [say(lang, u.count === 1
      ? "In your last photo I couldn't read {which}. Send me a closer photo of just that one. If it was only something in the background, never mind."
      : "In your last photo I couldn't read {which}. Send me a closer photo of just those. If they were only in the background, never mind.", { which })],
  };
}

// Free-form replies ("the second one is X", a voice note) go through the LLM when
// the simple parser doesn't understand them.
async function readReply(text, pending, dupes, deps) {
  const simple = parseConfirmation(text, pending.length);
  // "3. Emma by Jane Austen" and "1. yes" need more reading than "1 is Emma".
  const tricky = deps.interpret && simple.actions.some((x) => x.kind === 'correct' && /\sby\s|\sמאת\s|^(?:yes|no|כן|לא)(?![\p{L}\p{N}])/iu.test(x.text));
  if (simple.understood && !tricky) return simple.actions;
  // "Both" or "all" with nothing to say yes to isn't about books we skipped.
  if (!deps.interpret || (!pending.length && text.trim().split(/\s+/).length < 3 && saysAll(text))) return null;
  const r = await deps.interpret(text, pending, dupes).catch((e) => { if (!simple.understood) throw e; return null; });
  if (!r) return simple.understood ? simple.actions : null;
  const actions = [];
  for (const it of r.items || []) {
    if (!(it.n >= 1 && it.n <= pending.length)) continue;
    if (it.action === 'add') actions.push({ kind: 'accept', n: it.n });
    if (it.action === 'skip') actions.push({ kind: 'reject', n: it.n });
    if (it.action === 'rename' && it.title) actions.push({ kind: 'correct', n: it.n, text: it.title, author: it.author || '' });
  }
  if (r.rest === 'add') actions.push({ kind: 'accept_rest' });
  if (r.rest === 'skip') actions.push({ kind: 'reject_rest' });
  for (const t of r.second_copies || []) {
    const d = dupes.find((b) => norm(b.title) === norm(t)) || dupes.find((b) => titlesAgree(b.title, t));
    if (d) actions.push({ kind: 'second_copy', book: d });
  }
  return actions.length ? actions : null;
}

const HOUR = 3600000;
// What isn't kept for "you missed what I said" (feedback.js).
const UNHEARD = ['continue', 'complaint', 'new_subject', 'thanks', 'underage', 'adult', 'set_area', 'forget_area', 'forget_address', 'forget_chats'];
// "No, delete", "undo" and "not the second one" right after books were added are about those books
// (takeBack.js). For a day, "remove the one I just added" still is.
export const justAdded = (books, deps) => (books.some((b) => b.id) ? { at: now(deps), books: books.filter((b) => b.id).map(({ id, title }) => ({ id, title })) } : null);

const notFollowed = (lang) => say(lang, "Sorry, I didn't follow. You can ask me who has a book, how many books you have or who has yours, or send me a photo of your books to add them.");

export async function handleConfirmation(user, text, deps, state) {
  const lang = user.lang;
  const pending = state.pending || [];
  const dupes = state.recent_dupes || [];
  const actions = await readReply(text, pending, dupes, deps);
  if (!actions) {
    if (!pending.length) return { state, kind: 'unclear', replies: [notFollowed(lang)] };
    return { state, kind: 'unclear', replies: compose([say(lang, "Sorry, I didn't follow.")], pending, lang) };
  }

  const decided = new Map(); // index -> { add: book } | { skip: true }
  for (const a of actions) {
    if (a.kind === 'reject') decided.set(a.n - 1, { skip: true });
    if (a.kind === 'accept') {
      const p = pending[a.n - 1];
      decided.set(a.n - 1, p.match ? { add: p.match } : { add: { title: p.guess.title, author: p.guess.author, needs_isbn: true } });
    }
  }
  // People number their answer their own way ("3. Emma" for our 4), so a title goes to the book it names.
  const names = (p, title) => [p.guess?.title, p.match?.title].some((t) => t && titlesAgree(title, t));
  const taken = new Set(decided.keys());
  const corrections = actions.filter((a) => a.kind === 'correct').map((c) => {
    const other = names(pending[c.n - 1], c.text) ? -1 : pending.findIndex((p, i) => !taken.has(i) && names(p, c.text));
    return other < 0 ? c : { ...c, n: other + 1 };
  });
  if (corrections.length) {
    const looked = await deps.lookup(corrections.map((c) => ({ title: c.text, author: c.author || '' })), user);
    corrections.forEach((c, i) => {
      const r = pickMatch({ title: c.text, author: c.author }, looked[i]);
      // They told us what it is: use the catalogue entry if it agrees, author too, else their words.
      decided.set(c.n - 1, { add: r && sameAuthor(c.author, r.author) !== false ? r : { title: c.text, author: c.author || '', needs_isbn: true } });
    });
  }
  const rest = actions.find((a) => a.kind === 'accept_rest' || a.kind === 'reject_rest');
  if (rest) {
    pending.forEach((p, i) => {
      if (decided.has(i)) return;
      if (rest.kind === 'reject_rest' || (!p.match && !p.typed)) decided.set(i, { skip: true });
      else decided.set(i, { add: p.match || { ...p.guess, needs_isbn: true } });
    });
  }

  const ordered = [...decided.entries()].sort((a, b) => a[0] - b[0]).map(([, d]) => d);
  const copies = actions.filter((a) => a.kind === 'second_copy').map((a) => a.book);
  // One they have by now isn't added again, unless they said it's a second copy.
  const wanted = ordered.filter((d) => d.add).map((d) => d.add);
  const shelf = wanted.length && deps.existingBooks ? await deps.existingBooks(user) : [];
  const have = wanted.filter((b) => findOnShelf(b, shelf));
  const toAdd = [...wanted.filter((b) => !have.includes(b)), ...copies];
  const skipped = ordered.filter((d) => d.skip).length;
  const { added, failed } = toAdd.length ? await deps.addBooks(user, toAdd) : { added: [], failed: [] };
  const stillPending = pending.filter((_, i) => !decided.has(i));
  const leftover = [...stillPending, ...failed.map((b) => ({ guess: { title: b.title, author: b.author }, match: b }))];

  const parts = [];
  if (added.length) parts.push(warm(lang, say(lang, '✓ Added {titles}.', { titles: added.map((b) => short(b.title)).join(', ') }), added.length > 1 ? 'added_many' : 'added', added[0].title));
  for (const b of have) parts.push(say(lang, '{title} is already on your shelf.', { title: short(b.title) }));
  if (skipped && !added.length && !have.length) parts.push(say(lang, skipped === 1 ? 'Skipped that one.' : 'Skipped those.'));
  if (failed.length) parts.push(say(lang, failed.length === 1 ? "I couldn't save {titles}. I'll keep it on the list." : "I couldn't save {titles}. I'll keep them on the list.", { titles: list(failed, lang) }));
  const owned = added.length && deps.existingBooks ? (await deps.existingBooks(user)).length : null;
  if (owned && !leftover.length) parts[0] += ` ${shelfCount(lang, owned)}`;

  return { state: { ...state, pending: leftover, recent_dupes: dupes.filter((d) => !copies.includes(d)), last_added: justAdded(added, deps) }, replies: compose(parts, leftover, lang), added: added.length, owned };
}

// One photo of the book they're reading (reading.js), or books for their shelf.
async function handleImages(user, images, said, realDeps, state, lastRead, isbnAsk) {
  let deps = realDeps;
  if (images.length === 1 && (isbnAsk || (deps.reading && lastRead?.id))) {
    const seen = await deps.identify(images[0]);
    // The front cover of the book whose ISBN no catalogue knows.
    const [only] = seen.books;
    if (isbnAsk && seen.books.length === 1 && !untitled(only) && !only.isbn) only.isbn = isbnAsk.isbn;
    deps = { ...deps, identify: async () => seen };
    const back = deps.reading ? await handleBackPhoto(user, seen, said, lastRead, deps, state) : null;
    if (back) return back;
  }
  const asked = deps.reading && images.length === 1 ? await readingPhoto(said, lastRead, deps) : null;
  if (!asked) return handlePhoto(user, images, deps, state);
  const seen = await deps.identify(images[0]);
  if (seen.books.length > 1) return handlePhoto(user, images, { ...deps, identify: async () => seen }, state);
  const [guess] = seen.books;
  const [match] = guess ? await lookupAll([guess], user, deps) : [];
  return handleReadingPhoto(user, asked, guess, match, deps, state, lastRead, seen.unreadable_count ? null : seen.image);
}

const WANTS_LINK = /^(קישור|לינק|link|web|website|site|login|log in|sign in|my shelf|shelf|open shelf)[.!?]*$/i;

// "Hi Dewey" / "היי דיואי": a greeting, which gets the welcome rather than help.
const HELP = /^(?:help|menu|\?+|what can you do|עזרה|תפריט|מה אתה יודע לעשות)[?.! ]*$/i;
const GREETING = /^(hi|hey|hello|hiya|shalom|(?:good )?(?:morning|afternoon|evening)|היי|הי|שלום|אהלן|הלו|בוקר טוב|צהריים טובים|ערב טוב)(,?\s+(dewey|there|again|דיואי))?[\s!.?🤓👋☀️☕]*$/iu;

// "find" and "lend", offered to someone who isn't reading anything (reading.js). The ids
// are the buttons of older welcomes, which people can still tap.
export const MENU = [
  { id: 'dewey:find', re: /^(?:find(?: a)?(?: book)?|find a book to (?:borrow|read)|borrow(?: (?:a book|one))?|search|look for a book|למצוא|למצוא ספר|לחפש|לחפש ספר|חיפוש|לשאול ספר|מצא ספר)[.!? ]*$/i },
  { id: 'dewey:lend', re: /^(?:lend(?: (?:my books|a book|one))?|lend books|share(?: (?:my books|a book|one|books))?|add(?: my)? books|להשאיל(?: ספרים| את הספרים שלי)?|להוסיף ספרים|לשתף ספרים)[.!? ]*$/i },
];
const menuChoice = (said, payload) => (MENU.find((m) => m.id === payload) || MENU.find((m) => m.re.test(said)))?.id || null;

// After talking about a book: a friend's copy they could borrow, once, unless it's theirs already.
// Its own kind, so the friend's name never goes back to the model (memory.js).
async function whoHasIt(user, { title, author = '' }, answer, deps) {
  if (!deps.findBooks || answer.state.has_told === title) return answer;
  const [found, mine] = await Promise.all([handleFind(user, { title, author }, { findBooks: deps.findBooks }, answer.state), deps.myBooks ? deps.myBooks(user) : []])
    .catch((e) => { console.error('agent whoHasIt', e.message); return [{}, []]; });
  if (found.kind !== 'find_free' || byTitle(title, mine).length) return answer;
  return { kind: 'chat_find', state: { ...found.state, has_told: title }, replies: [`${answer.replies[0]}\n\n${found.replies[0]}`] };
}

// Someone's first message, when he knows where they are (else mapWelcome in strangers.js): who he is, and one
// question. After that, greetAgain. Their page comes next (reading.js).
const welcome = (lang) => [
  say(lang, "Hi, I'm Dewey 🤓, Shelf's librarian. I remember your page in every book, and help friends and groups borrow each other's books."),
  say(lang, OPENER),
].join('\n\n');

// A made-up example of the photo we want (public/dewey/photo-example.jpg): books face
// down, barcodes showing, no words, so it works in every language.
export const PHOTO_EXAMPLE = `${process.env.APP_URL || 'https://shelf.is'}/dewey/photo-example.jpg`;
// The three photos he can read, side by side: covers, barcodes on the backs, and a shelf.
const PHOTO_WAYS = PHOTO_EXAMPLE.replace('photo-example', 'photo-ways');
const lendTip = (lang) => ({ text: lendText(lang), image: PHOTO_WAYS });
// The first time he asks someone for a photo, that picture comes with it, once (Shimon, December
// 2026). WhatsApp then keeps it among the photos of the chat. It takes at most 1,024 characters.
function showWays(out) {
  const last = out.replies.at(-1);
  if (out.state.ways_shown || typeof last !== 'string' || last.length > 1000) return out;
  return { ...out, state: { ...out.state, ways_shown: true }, replies: [...out.replies.slice(0, -1), { text: last, image: PHOTO_WAYS }] };
}
const lendText = (lang) => say(lang, "Send me a photo of your books (in HD): up to 10 lying flat, covers or barcodes showing, or one shelf of your bookcase (up to about 30), spines showing. I'll add them to your shelf, and your friends and groups can ask to borrow them. You say yes or no each time.");

// "Find a book": ask what they want, with a few books they could borrow right now.
async function findIntro(user, deps, state) {
  const { lang } = user;
  const ask = say(lang, 'Tell me a title or an author, and I\'ll see who has it.');
  state = { ...state, awaiting_title: true };
  if (!deps.joinByCode) return { state, replies: [ask] };
  const r = await handleCommand(user, { type: 'books' }, deps, state);
  const { alone } = deps.availableBooks ? await deps.availableBooks(user, {}).catch(() => ({})) : {};
  if (alone) {
    // Nobody to borrow from yet: a search still says how many people on Shelf have it.
    return { state: r.state, replies: [[
      `${ask} ${say(lang, "You're not connected to anyone yet, so I'll tell you how many people on Shelf have it.")}`,
      say(lang, 'To borrow from friends, text "invite" and forward my message to them. Their books show up here as they join.'),
    ].join('\n\n')] };
  }
  const list = r.replies[0] || '';
  return { state: r.state, replies: [list.startsWith('📚') ? `${ask}\n\n${say(lang, 'Or pick one of these:')}\n${list}` : `${ask}\n\n${list}`, ...r.replies.slice(1)] };
}

// Past this many books, they know their way around: no more tips.
const FEW_BOOKS = 12;

// After one path, offer the other, once each.
const offerFind = (lang) => say(lang, 'Looking for something to read? Text "find" and a title, or "books" to see what you can borrow.');

const help = (lang, tasks) => [
  say(lang, 'Hi, I\'m Dewey 🤓 from Shelf. Send me a photo of your books and I\'ll add them to your shelf, or ask me who has a book ("anyone have Piranesi?").'),
  say(lang, 'Text "books" to see what you can borrow, "invite" to add friends, or "start a group for" and a name for a whole group chat.'),
  tasks && say(lang, 'You can also just tell me things, like "I gave Dana the book", "remind Sam" or "remove Sapiens".'),
  say(lang, 'Best photo: up to 10 books lying flat, covers or barcodes showing, or one shelf with the spines showing, sent in HD.'),
].filter(Boolean).join('\n');

function scanLimitReply(user, limit) {
  return say(user.lang, "That's {limit} photos today, which is my daily limit 📚 Send me more tomorrow.", { limit });
}

// The website's "Text Dewey" button types these, and only signed-out people see it. A member who
// taps it may have wanted their shelf there, so he says how, at most once a week. Nobody new is
// asked: it's one more thing to decide (Shimon, December 2026).
const bare = (s) => String(s || '').replace(/[\s!.?🤓👋]+$/u, '').trim().toLowerCase();
const FROM_SITE = new Set(SITE_GREETINGS.map(bare));
const OFFER_EVERY = 7 * 24 * 60 * 60 * 1000;
function offerWebsite(out, text, lang, at) {
  if (!FROM_SITE.has(bare(text)) || at - (out.state.site_offered || 0) < OFFER_EVERY) return out;
  return { ...out, state: { ...out.state, site_offered: at }, replies: addLine(out.replies, say(lang, 'Want to use the website too? Text "link".')) };
}

// After these he may ask, once, where someone is: nothing else is waiting for an answer.
const ASK_TOWN = ['borrow_request', 'wish', 'invite'];
const ASK_NEW = ['help', 'explain', 'chat', 'unclear', 'popular']; // and these, for someone new who hasn't seen the map
const VAGUE = /^(?:(?:something|anything|some|a (?:good|great|nice|new|fun|funny|short|light|sad|scary|happy|quick|fantasy|crime|sci-fi)|good|funny|algo|algum|algún|un (?:buen )?livre|un (?:buen )?libro|quelque chose|etwas|ein (?:gutes )?buch|um (?:bom )?livro)(?=\s|$)|משהו|ספר (?:טוב|מצחיק|קליל|מותח|קצר)|شيء|شيئا|كتاب جيد|कुछ|好看的|有趣的)/i;
const NOT_AN_ANSWER = /^(?:no|nope|nah|ok|okay|cancel|stop|never ?mind|nothing|thanks|thank you|לא|לא משנה|ביטול|עזוב|תודה|אוקיי|סבבה|yes|yeah|cool|great|wow|nice|כן|מעולה|איזה יופי)[.!? ]*$/i;
const NOT_A_TITLE = /[?？؟]|^(?:how|what|why|where|when|who|is|are|do|does|can|i|i'm|איך|מה|למה|איפה|מתי|מי|אני|האם|cómo|por qué|comment|pourquoi|كيف|لماذا|क्या|कैसे)(?=\s|$)|怎么|为什么/i;

// Their answer about handing over a book, unless it's clearly something else.
function readHandAnswer(said, location, hand, spoke) {
  const known = toEnglish(said, spoke);
  const plain = known?.text || said;
  const elsewhere = /[?？؟]\s*$/.test(said) || !!readJoinCode(said) || GREETING.test(plain) || HELP.test(plain) || WANTS_LINK.test(plain) || !!askedFor(plain) || !!menuChoice(plain)
    || (plain.split(/\s+/).length === 1 && !!readCommand(plain, {})) || !!readReading(plain, null);
  const answer = readHand({ said: plain, written: said, location, elsewhere }, hand);
  return answer && { ...answer, lang: known && (answer.yes || answer.no) ? known.lang : null };
}

export async function handleMessage({ user: who, text, images = [], audio = null, isNew = false, payload = '', quote = null, location = null, video = false, next = null }, given) {
  // Every book this message adds, whichever way, to ask for the covers that are missing (coverAsk.js).
  const newBooks = [];
  const deps = given.addBooks ? { ...given, addBooks: async (...a) => { const r = await given.addBooks(...a); newBooks.push(...r.added); return r; } } : given;
  const state = (await deps.loadState(who)) || {};
  // Someone who said they're under 18 (age.js). Nothing they write or send is read any further, or kept.
  const minor = state.underage || (!images.length && !audio && saysUnderage(text, { inBook: !!state.reading?.id }));
  if (minor) {
    const adult = !!state.underage && saysAdult(text);
    const lang = chooseLang(String(text || ''), state, who);
    await deps.saveState(who, { ...state, lang, underage: !adult, updated_at: new Date().toISOString() });
    if (deps.record && !state.underage) await deps.record({ ...who, lang }, { kind: 'underage' });
    return { replies: [adult ? sorryAdult(lang) : forAdults(lang)], underage: !adult };
  }
  // The book he suggested to borrow, for a day (suggest.js).
  if (state.offer?.suggested && !suggested(state, now(deps))) state.offer = null;
  const standing = state.offer?.suggested ? state.offer : null;
  // Older versions kept already-owned books on the pending list; they're skipped now.
  if (state.pending) state.pending = state.pending.filter((p) => !p.duplicate);
  let said = String(text || '').trim();
  let heard = '';
  if (audio && deps.transcribe) {
    heard = String(await deps.transcribe(audio) || '').trim();
    said = [said, heard].filter(Boolean).join(' ');
  }
  // Answer in the language they wrote in (see lang.js).
  // Commands and questions in the newer languages become the English for them; `written`
  // keeps their own words. An invite link's text is read as it is.
  // "/books", picked from the list WhatsApp shows when someone types "/": the plain word, which
  // says nothing about their language.
  const picked = said.match(SLASH)?.[1];
  if (picked) said = picked;
  const written = said;
  const spoke = currentLang(state, who); // the language so far
  // "English please", "why are you writing Hebrew?" (language.js). Whatever he asked before still stands.
  const speak = images.length ? null : readLanguage(said, state, who);
  if (speak && !isNew) {
    state.lang = speak.lang || spoke;
    const replies = [languageReply(speak, spoke)];
    await deps.saveState(who, { ...state, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record({ ...who, lang: state.lang }, { kind: 'language', text: said, voice: !!audio, replies });
    return { replies };
  }
  // A book someone lent them, from the link the lender sent (loanLink.js).
  const lent = deps.claimLoan && !images.length ? readLoanCode(said) : null;
  if (lent) {
    const user = { ...who, lang: chooseLang(said, state, who) };
    const r = await confirmLoan(user, lent, deps, { ...state, task: null }, { isNew });
    await deps.saveState(who, { ...r.state, lang: user.lang, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: 'loan_link', text: said, replies: r.replies });
    return { replies: r.replies };
  }
  // Not let in yet, while Shelf is invite-only. Only an invite link gets any further, and what
  // they wrote isn't kept.
  if (deps.stillWaiting && (images.length || !readJoinCode(said)) && await deps.stillWaiting(who)) {
    const user = { ...who, lang: toEnglish(said, spoke)?.lang || chooseLang(said, state, who) };
    const replies = [(state.waitlisted && reaction(said)) || waitlistReply(user, state)];
    await deps.saveState(who, { ...state, lang: user.lang, waitlisted: true, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: 'waitlist' });
    return { replies, waitlisted: true };
  }
  // A video of their shelves. Photos are sharper, and WhatsApp's videos are too small to read spines.
  if (video && !images.length) {
    const user = { ...who, lang: chooseLang(said, state, who) };
    const replies = [say(user.lang, "I can't watch videos yet. Send me photos instead, one shelf at a time and close enough to read the spines, and I'll list the books.")];
    await deps.saveState(who, { ...state, lang: user.lang, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: 'video', text: said, replies });
    return { replies };
  }
  // "Tell Dana yes", typed in by a link in the email about her request.
  const answered = deps.doTask && !images.length ? readAnswer(said) : null;
  if (answered) {
    const user = { ...who, lang: answered.lang };
    const r = await startTask(user, answered, deps, { ...state, lang: answered.lang });
    await deps.saveState(who, { ...r.state, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: r.kind, text: said, voice: !!audio, replies: r.replies });
    return { replies: r.replies };
  }
  // "It's mine", "yes" or "2", about the books on their last photo (photoAsk.js).
  const onPhoto = said && !images.length && !payload ? readPhotoAsk(toEnglish(said, spoke)?.text || said, said, state, now(deps)) : null;
  // A book from a street bookcase: its sticker's code, "I took it", "I left it" (street.js).
  if (deps.street && !images.length && !payload && !onPhoto) {
    const at = now(deps);
    const street = state.hand ? null : waitingStreet(state, at);
    const known = toEnglish(said, spoke);
    const plain = known?.text || said;
    const elsewhere = !!readJoinCode(said) || GREETING.test(plain) || HELP.test(plain) || WANTS_LINK.test(plain) || !!askedFor(plain) || !!menuChoice(plain) || !!readCommand(plain, state);
    const naming = street?.ask === 'title' && street.last;
    const notTitle = naming && (NOT_AN_ANSWER.test(plain) || NOT_A_TITLE.test(plain));
    const answer = !notTitle && ((known && !readSticker(said) && readStreet(plain, street, { elsewhere })) || readStreet(said, street, { location, elsewhere }));
    if (answer) {
      const user = { ...who, lang: known?.lang || (answer.pick || answer.place || answer.lat !== undefined ? spoke : chooseLang(said, state, who)) };
      const r = await handleStreet(user, answer, deps, state, at, { isNew });
      await deps.saveState(who, { ...noteTurn(r.state, r.words, r.kind, at), lang: user.lang, updated_at: new Date(at).toISOString() });
      if (deps.record) await deps.record(user, { kind: r.kind, text: r.words, voice: !!audio, replies: r.replies });
      return { replies: r.replies };
    }
    if (street?.last) state.street = { ...street, last: false, ...(naming && NOT_AN_ANSWER.test(plain) && { put: null }) };
  }
  // Stars for whoever they lent to or borrowed from (rate.js).
  if (state.rate && deps.rate) {
    const stars = images.length || payload ? null : readRate(said, state, now(deps));
    if (stars) {
      const user = { ...who, lang: spoke };
      const r = await answerRate(user, stars, deps, state);
      await deps.saveState(who, { ...r.state, updated_at: new Date().toISOString() });
      if (deps.record) await deps.record(user, { kind: r.kind, text: written, voice: !!audio, replies: r.replies });
      return { replies: r.replies };
    }
    if (!reaction(said)) state.rate = { ...state.rate, last: false };
  }
  // Their answer to the list of books on a photo of their shelf (shelfPhoto.js).
  if ((state.shelf || state.last_added?.shelf) && !images.length && !payload && !onPhoto) {
    const known = toEnglish(said, spoke);
    const plain = known?.text || said;
    const elsewhere = !!readJoinCode(said) || GREETING.test(plain) || HELP.test(plain) || WANTS_LINK.test(plain) || !!askedFor(plain) || !!menuChoice(plain) || !!readCommand(plain, state);
    const answer = await shelfAnswer(said, state, deps, elsewhere, !!heard);
    const change = answer || (standing && readOffer(plain, standing)) ? null : await shelfAfter(said, state, deps, elsewhere, !!heard);
    if (answer || change) {
      // A number or a title says nothing about their language.
      const user = { ...who, lang: (answer || change).fixes?.length ? spoke : known?.lang || chooseLang(said, state, who) };
      const r = answer ? await answerShelf(user, answer, deps, state) : await changeAdded(user, change, deps, state);
      if (r) {
        // What they wanted to borrow was waiting for a book of theirs (shareFirst.js).
        const sent = newBooks.length ? await sendHeld(user, deps, r.state) : null;
        if (sent?.line) [r.state, r.replies] = [sent.state, addNews(r.replies, sent.line)];
        const borrow = r.shelf.added && !sent?.line && !waitingShelf(r.state, now(deps)) && !asksSomething(r.replies.at(-1)) ? await suggestOne(user, newBooks, deps, r.state) : null;
        if (borrow) [r.state, r.replies] = [borrow.state, addLine(r.replies, borrow.line)];
        const covers = askForCovers(user, newBooks, deps, r.state, !!borrow || !!waitingShelf(r.state, now(deps)));
        r.state = covers.state;
        if (covers.line) {
          r.replies = addLine(r.replies, covers.line);
          await deps.coversAsked?.(covers.asked);
        }
        const nudge = r.shelf.added && !borrow && !covers.line && !sent?.line && !r.state.shelf ? inviteNudge(user, deps, r.state) : null;
        const near = r.shelf.added && !borrow && !covers.line && !sent?.line && !r.state.shelf ? await nearNudge(user, deps, r.state, now(deps)) : null;
        if (near) {
          Object.assign(r, withMap({ state: near.state, replies: addLine(r.replies, near.line) }));
        } else if (nudge) {
          r.replies = addLine(r.replies, nudge);
          r.state = { ...r.state, invite_nudged: true };
        }
        r.state = noteTurn({ ...r.state, lang: user.lang }, written, r.kind, now(deps));
        await deps.saveState(who, { ...r.state, updated_at: (deps.now?.() || new Date()).toISOString() });
        if (deps.record) {
          await deps.record(user, { kind: r.kind, text: written, voice: !!audio, replies: r.replies, shelf: r.shelf, suggest: borrow ? 'offered' : '' });
          if (r.shelf.added) await deps.record(user, { kind: 'added_books' });
        }
        return { replies: r.replies };
      }
    }
  }
  if (state.shelf) state.shelf = { ...state.shelf, last: false };
  // Their answer to a message about books he got wrong (bookFix.js).
  const fix = waitingFix(state, now(deps));
  if (fix && !images.length && !payload && said && !state.pending?.length && deps.doTask) {
    const known = toEnglish(said, spoke);
    const plain = known?.text || said;
    const elsewhere = !!readJoinCode(said) || GREETING.test(plain) || HELP.test(plain) || WANTS_LINK.test(plain) || !!askedFor(plain) || !!menuChoice(plain) || !!readCommand(plain, state);
    const answer = elsewhere ? null : await readFix(plain, fix, deps);
    if (answer) {
      const user = { ...who, lang: answer.books.length ? spoke : known?.lang || chooseLang(said, state, who) };
      const r = await answerFix(user, answer, fix, deps, { ...state, task: null, offer: null }, now(deps));
      r.state = noteTurn({ ...r.state, lang: user.lang }, written, r.kind, now(deps));
      await deps.saveState(who, { ...r.state, updated_at: (deps.now?.() || new Date()).toISOString() });
      if (deps.record) {
        await deps.record(user, { kind: r.kind, text: written, voice: !!audio, replies: r.replies });
        if (r.added) await deps.record(user, { kind: 'added_books' });
      }
      return { replies: r.replies };
    }
  }
  state.book_fix = fix && { ...fix, last: false };
  // How a book changes hands: a button, or what he asked to pass on (handover.js). Read before
  // anything else, because it can be an address, which nothing else should see or keep.
  const hand = state.hand;
  state.hand = null;
  // A photo while he's asking where the book is.
  if (images.length === 1 && deps.keepPhoto && wantsSpot(hand, now(deps))) {
    const user = { ...who, lang: said ? chooseLang(said, state, who) : spoke };
    const r = await spotPhoto(user, images[0], said, hand, await deps.openHandovers(user), deps, state).catch((e) => { console.error('agent spot', e.message); return null; });
    if (r) {
      await deps.saveState(who, { ...r.state, lang: user.lang, updated_at: new Date().toISOString() });
      if (deps.record) await deps.record(user, { kind: r.kind, text: r.words, photos: 1 });
      return { replies: r.replies };
    }
  }
  const handTap = deps.openHandovers ? handButton(payload) : null;
  const handSaid = handTap || !hand || !deps.openHandovers || payload || images.length ? null : readHandAnswer(said, location, hand, spoke);
  // The photo was of books for their shelf after all.
  let forShelf = false;
  if (handSaid?.add) {
    images = [await deps.openPhoto(who, hand.photo)];
    await deps.dropPhoto(who, hand.photo);
    said = '';
    forShelf = true;
  } else if (handTap || handSaid) {
    const user = { ...who, lang: handSaid?.lang || spoke };
    const r = handTap ? await handleHandButton(user, handTap, deps, state) : await answerHand(user, handSaid, hand, deps, state);
    const about = handTap?.id || (!hand.all && !hand.list && hand.id);
    if (about) r.state.hand_last = { id: about, at: Date.now() }; // "remind him" is then about this one
    await deps.saveState(who, { ...r.state, lang: user.lang, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: r.kind, text: r.words, voice: !!audio });
    return { replies: r.replies };
  }
  // "Do you know Sam?", before a yes to someone who came through their invite link (know.js).
  const know = state.know;
  state.know = null;
  const knowTap = deps.asker ? knowButton(payload) : null;
  const knowKnown = know && !payload && !images.length ? toEnglish(said, spoke) : null;
  const knowSaid = knowTap || !know || !deps.asker || payload || images.length ? null : readKnow(knowKnown?.text || said, know);
  if (knowTap || knowSaid) {
    const user = { ...who, lang: knowKnown?.lang || spoke };
    const r = knowTap ? await handleKnowButton(user, knowTap, deps, state) : await answerKnow(user, knowSaid, know, deps, state);
    await deps.saveState(who, { ...r.state, lang: user.lang, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: r.kind, text: r.words, voice: !!audio });
    return { replies: r.replies };
  }
  let onArea = false; // they told him where they are in a sentence
  let link = null; // what came of a friend's link, when they didn't say where they are
  const known = readJoinCode(said) ? null : toEnglish(said, spoke);
  if (known) said = known.text;
  // "How many books do I have?", "who has my Dune?" (about.js)
  const asksAbout = !!deps.myBooks && !!deps.classify && !images.length && !menuChoice(said, payload) && !readJoinCode(said) && maybeAbout(written);
  // After joining, a title is only a hint: "how does this work?" isn't one.
  const question = state.awaiting_title === 'maybe' && NOT_A_TITLE.test(said);
  // The title we asked for says nothing about their language: "Dune", "El Aleph".
  // What Dewey asked last ("Mark Dune as lent to Dana?"). Anything but an answer drops it.
  const task = state.task;
  state.task = null;
  const command0 = images.length || payload || state.naming_group ? readCommand(said, state) : await readGroupInvite(written, readCommand(said, state), state, who, deps, now(deps));
  const askedToStart = !!state.starting_group;
  state.starting_group = null; // only the next message answers "Shall I start it?"
  // "That's wrong" (feedback.js). About unsure books it's an answer, read further down.
  const complaint = !images.length && !state.pending?.length && complains(said);
  const expecting = state.feedback; // he asked what they expected
  state.feedback = false;
  const forget = state.forget && !images.length ? readForget(said) : null; // he asked whether to forget their chats
  state.forget = false;
  // "I don't know anyone here": telling them to invite friends is no answer to that.
  const nobody = !!deps.nearbyState && !images.length && !payload && KNOWS_NOBODY.test(written);
  const looksElse = command0 || askedFor(said) || menuChoice(said, payload) || GREETING.test(said) || HELP.test(said) || WANTS_LINK.test(said) || asksAbout || complaint;
  // Whether to share their books with readers nearby (strangers.js).
  const nearAsk = state.near_ask;
  state.near_ask = false;
  const onNear = nearAsk && !images.length && !payload ? readNearAsk(said) : null;
  const onTask = task && !images.length && !(looksElse && ['title', 'person'].includes(task.step)) ? readTask(said, task, written, who.phone_number) : null;
  // "Page 135", or an answer to what Dewey asked about the book they're reading (reading.js).
  const lastRead = state.reading;
  state.reading = null;
  // The neighborhood or town he asked for, or a location shared in WhatsApp (near.js).
  const areaAsk = state.area_ask;
  state.area_ask = null;
  const areaSaid = !deps.setArea || images.length || onTask ? null
    : location || (looksElse || complaint || (known && !/^no\b/i.test(said)) ? null : readArea(said, areaAsk));
  // An ISBN, typed or asked about, or the title of one no catalogue has (isbnTalk.js).
  const isbnAsk = state.isbn_ask;
  state.isbn_ask = null;
  const isbnSaid = !images.length && !areaSaid && deps.lookupIsbn && !onTask && !complaint && !state.naming_group && !askedFor(said) && !(state.pending?.length > 1) ? readIsbn(written) : null;
  let onReading = deps.reading && !images.length && !areaSaid && !isbnSaid && !onTask && !complaint && !state.naming_group ? readReading(said, lastRead, !!looksElse) : null;
  const elsewhere = !!lastRead && !onTask && !images.length && changesSubject(written);
  if (elsewhere) onReading = null;
  // "Finished", from someone who isn't reading anything, is about something else, such as their photos.
  if (onReading?.kind === 'finished' && !lastRead && !(await deps.reading(who)).reading.length) onReading = null;
  // He asked for the title of a book they'd lend (addBook.js).
  const lendAsk = state.lend_ask?.until > now(deps) ? state.lend_ask : null;
  state.lend_ask = null;
  const lendTitle = !!lendAsk && !!said && !images.length && !payload && !state.pending?.length && !looksElse && !known && !onTask && !onReading && !areaSaid && !isbnSaid && !reaction(written);
  const lendBare = lendTitle && said.length <= 120 && !NOT_A_TITLE.test(said) && !NOT_AN_ANSWER.test(said) && !VAGUE.test(said);
  const titleOnly = lendBare && said.split(/\s+/).length <= 6 || state.awaiting_title && !complaint && !known && !question && !asksAbout && !askedFor(said) && !GREETING.test(said) && !menuChoice(said) && !readCommand(said);
  const isbnTitle = isbnAsk && !areaSaid && !images.length && said && !isbnSaid && !onTask && !onReading && !looksElse && !known && !NOT_A_TITLE.test(said) && !NOT_AN_ANSWER.test(said) && !reaction(written);
  // "Is it Dune?", about the back of a book.
  const isbnGuess = isbnAsk?.maybe && !images.length && !isbnSaid && !onTask && !onReading ? /^(?:yes|yeah|yep|yup|correct|right|it is|כן|נכון)\b|^(?:כן|נכון)/iu.test(said) ? 'yes' : /^(?:no|nope|nah|לא)[.!? ]*$/iu.test(said) ? 'no' : '' : '';
  // A title or a name says nothing about their language, but "yes please" does.
  const names = onTask?.title || onTask?.item || onReading?.title || onReading?.item || titleOnly || isbnTitle || areaSaid?.place;
  let lang = speak?.lang || known?.lang || (names || picked ? spoke : chooseLang(said, state, who));
  state.lang = lang;
  const user = { ...who, lang };

  // About a deposit: "deposit 100", "card", "she never returned it".
  const deposit = !images.length && !onTask && !onReading && !isbnSaid && !isbnTitle && !areaSaid && said && deps.depositState ? await handleDeposit(user, said, deps, state) : null;
  if (!deposit) state.deposit_pick = null; // a later "2" answers something newer

  // Asked what to call a new group, they turned to something else: a tap on "Find a book"
  // or "who has Dune?" isn't the group's name.
  if (state.naming_group && (menuChoice(said, payload) || askedFor(said) || GREETING.test(said) || WANTS_LINK.test(said)
    || (asksAbout && /[?？؟]\s*$/.test(written)))) state.naming_group = false;

  // Joining by invite link, browsing, inviting and groups (invite.js).
  let command = !images.length && !deposit && !onTask && !onReading && deps.joinByCode ? (command0?.type === 'start_group' && !askedToStart ? readCommand(said, state) : command0) : null;
  let doing = null; // () => what they asked for in their own words
  // A location nobody asked for is the quickest way to ask for the nearest street bookcase.
  if (location && areaSaid && !areaAsk && deps.street) doing = () => handleStreet(user, location, deps, state, now(deps));
  else if (areaSaid) doing = () => handleArea(user, areaSaid, deps, state, areaAsk);
  else if (isbnSaid) doing = () => handleIsbn(user, isbnSaid, deps, state, lastRead);
  else if (isbnGuess === 'yes') doing = () => nameIsbn(user, isbnAsk.maybe, isbnAsk, deps, state, true);
  else if (isbnGuess === 'no') doing = () => whichBook(user, isbnAsk.isbn, state);
  else if (isbnTitle) doing = () => nameIsbn(user, written, isbnAsk, deps, state);
  if (onNear) doing = () => answerNearAsk(user, onNear, deps, state);
  else if (nobody && !doing && !onTask && !onReading) doing = () => readersNearby(user, deps, state, { nobody: true });
  if (forget) doing = () => answerForget(user, forget, deps, state);
  // "No books", or no photo, after "Your turn!" (shareFirst.js).
  const share = waitingShare(state, now(deps));
  if (state.share_first) state.share_first = share && { ...share, last: false };
  if (!doing && !images.length && !payload && !onTask && !onReading && !state.pending?.length && saysNoBooks(said)) doing = () => noBooks(user, deps, state);
  else if (share?.last && !doing && !images.length && !command && NO.test(said)) doing = () => ({ kind: 'offer_no', state: { ...state, share_first: null, offer: null }, replies: [say(lang, "OK, I won't ask.")] });
  if (onPhoto && !doing && !onTask && !onReading) doing = () => handlePhotoAsk(user, onPhoto, '', deps, state);
  state.photo_ask = waitingPhoto(state, now(deps));
  const askedWhich = state.photo_ask?.ask === 'which' && state.photo_ask.last !== false;
  if (state.photo_ask && !images.length) state.photo_ask = { ...state.photo_ask, last: false };
  if (doing) command = null;
  const since = state.last_added ? now(deps) - state.last_added.at : Infinity;
  const recent = since < 24 * HOUR ? state.last_added.books : null;
  const fresh = since < HOUR && !state.last_added.later ? recent : null; // he has just said so
  if (recent && deps.doTask && !images.length && !deposit && !onTask && !onReading && !doing && (!command || ['remove', 'undo'].includes(command.type))) {
    const back = readTakeBack(said);
    // Later that day "undo" can be about anything, but "remove both" can't.
    if (back && (fresh || (command?.type === 'remove' && !back.one)) && (!state.pending?.length || back.clear)) {
      command = null;
      doing = () => takeBack(user, back, deps, state, recent);
    }
  }
  const addedBefore = state.last_added;
  state.last_added = recent && !images.length ? { ...state.last_added, later: true } : null;
  if (lendAsk && !standing && (lendTitle || known) && !doing && !command && NO.test(said)) doing = () => ({ kind: 'offer_no', state, replies: [say(lang, 'No problem!')] });
  // "No", right after he asked for a photo of a cover.
  const coverAsk = waitingCovers(state, now(deps));
  if (coverAsk) state.cover_ask = { ...coverAsk, last: false };
  if (coverAsk?.last && !images.length && !doing && !command && !onTask && !onReading && !state.pending?.length && NO.test(said)) doing = () => ({ kind: 'offer_no', state: { ...state, cover_ask: null }, replies: [say(lang, 'No problem!')] });
  let unclearRemove = null;
  // "Remove Sapiens" is a book, unless a friend has that name.
  if (command?.type === 'remove' && deps.doTask) {
    const [mine, { friends = [] } = {}] = await Promise.all([deps.myBooks(user), deps.people?.(user)]);
    const { name } = command;
    if (byTitle(name, mine).length && !friends.some((f) => sameName(name, f) || f.toLowerCase().includes(name.toLowerCase()))) {
      command = null;
      doing = () => startTask(user, { kind: 'remove', title: name, recent }, deps, state);
    }
    // "Remove the Harari one": neither a title nor a friend, the day they added books.
    else if (recent && deps.classify && !friends.some((f) => sameName(name, f))) unclearRemove = command;
  }

  // A book they're looking for: "anyone have Piranesi?", or a voice note saying so.
  const free = !images.length && !deposit && !onTask && !onReading && !doing;
  const offerAnswer = free && !command && state.offer ? readOffer(said, state.offer) : null;
  let wanted = free && !command && !offerAnswer && deps.findBooks ? askedFor(said) : null;
  // The answer to "Tell me a title or an author": a bare "Dune" is the title.
  const awaiting = state.awaiting_title;
  state.awaiting_title = false;
  if (!wanted && awaiting && !complaint && !known && !question && !asksAbout && free && !command && !offerAnswer && said && deps.findBooks
    && !NOT_AN_ANSWER.test(said) && !GREETING.test(said) && !WANTS_LINK.test(said)) {
    const by = said.replace(/[?.!]+$/, '').match(/^(.+?)\s+(?:by|מאת|של)\s+(.+)$/i);
    wanted = by ? { title: by[1].trim(), author: by[2].trim() } : { title: said.replace(/[?.!]+$/, '').trim(), author: '' };
  }
  // "I want to read something funny" looks like a title, but asks for a suggestion. So does
  // "what day is it?" when he has just asked for a title.
  const looked = wanted && ((deps.pickBooks && VAGUE.test(wanted.title)) || (deps.nearby && deps.classify && NEAR_ME.test(wanted.title)) || (deps.converse && deps.classify && awaiting && NOT_A_TITLE.test(said))) ? wanted : null;
  if (looked) wanted = null;
  // Everything else, in their own words: a question, a loan, a change to their shelf.
  // Returns true when it's something Dewey can do.
  let understood = false;
  const quoted = images.length ? null : await readQuote(quote, user, state, deps);
  let took = null; // the intent he took it for
  const understand = async (words, first = '', wrong = '') => { // first: what they really wrote, when words restates an earlier message
    const again = !!first;
    understood = true;
    const c = await deps.classify(words, lastRead?.ask === 'start' ? OPENER : lendTitle && !again ? LEND_ASK : '', talkSoFar(state, deps.now?.().getTime()), again ? null : quoted, !!lastRead?.checkin, recent?.length || 0, wrong, photoTitles(state, now(deps))).catch((e) => { console.error('agent classify', e.message); return null; });
    took = c?.intent || null;
    // Kept for an hour, in case they say he missed it. Never an address or a place.
    state.heard = c && !c.details && !c.place && !UNHEARD.includes(c.intent) ? { words: words.slice(0, 500), intent: c.intent, at: now(deps) } : null;
    // Said in a way age.js doesn't know.
    if (c?.intent === 'underage') {
      if (!known && LANGS.includes(c.written_in) && !detectLang(words)) lang = state.lang = user.lang = c.written_in;
      doing = () => ({ kind: 'underage', state, replies: [forAdults(lang)] });
      wanted = command = null;
      return true;
    }
    // Words detectLang doesn't know: the model says which language they're in.
    if (!known && !names && LANGS.includes(c?.written_in) && !detectLang(words)) lang = state.lang = user.lang = c.written_in;
    // "And?", "respond to this": what they had asked before, as if they had just written it.
    // After small talk ("So?") there is nothing to do again: he carries on with it (chat.js).
    if (c?.intent === 'continue' && c.request?.trim() && !again && !quoted?.a) return understand(c.request.trim().slice(0, 500), words);
    // A title on its own that the model doesn't know is still a title.
    if (lendBare && !again && (!c || c.intent === 'other')) return false;
    const found = { about: null, wanted: null, command: null, doing: null };
    // Everything else: small talk and questions about the world (chat.js).
    const chat = async () => {
      // "Is it any good?", right after a photo.
      const [shown] = c?.title && photoTitles(state, now(deps)).length ? meantBooks(state, [c], now(deps)) : [];
      const about = shown && !(first || words).toLowerCase().includes(shown.title.toLowerCase()) ? `\n(The book I mean: ${shown.title}${shown.author ? ` by ${shown.author}` : ''})` : '';
      const answer = deps.converse ? await handleChat(user, `${first || words}${about}`, deps, { ...state, reading: lastRead }, quoted) : null;
      if (answer) found.doing = () => (c?.intent === 'chat' && c.title ? whoHasIt(user, c, answer, deps) : answer);
    };
    if (task && deps.doTask && canRedate(task, c)) found.doing = () => redate(user, c, deps, { ...state, task });
    else if (deps.myBooks && c?.intent === 'question' && TOPICS.includes(c.topic)) found.doing = () => handleAbout(user, c, deps, state);
    else if (deps.forgetPlace && c?.intent === 'forget_address') found.doing = () => forgetPlace(user, deps, state);
    else if (deps.openHandovers && c?.intent === 'picked_up') found.doing = async () => await gotBook(user, { title: c.title || '', person: c.person || '' }, deps, state) || nothingToHandOver(lang, state);
    else if (deps.openHandovers && c?.intent === 'handover') {
      found.doing = async () => {
        const asked = { how: c.how || '', details: c.details || '', title: c.title || '', person: c.person || '', all: !c.person && !c.title && saysAll(words) };
        const plan = await startHandover(user, asked, deps, state);
        if (plan) return plan;
        // Not approved yet: that comes first.
        const waiting = (await deps.openRequests?.(user) || []).filter((r) => r.status === 'pending' && (!c.person || sameName(c.person, r.name)) && (!c.title || byTitle(c.title, [r]).length));
        return waiting.length ? { ...await startTask(user, { kind: 'approve', title: asked.title, person: asked.person }, deps, state), hush: true, words: '[handover]' } : nothingToHandOver(lang, state);
      };
    }
    // "What's it about?", instead of an answer to "add it to your shelf, or give you a summary?".
    else if (askedWhich && c?.intent === 'chat' && c.title?.trim() && isPhotoAdd(state, [c], now(deps))) found.doing = () => handlePhotoAsk(user, { want: 'about' }, words, deps, state);
    else if (c?.intent === 'add_book') {
      const books = c.books?.length ? c.books : [{ title: c.title, author: c.author }];
      if (isPhotoAdd(state, books, now(deps))) found.doing = () => handlePhotoAsk(user, { add: meantBooks(state, books, now(deps)) }, words, deps, state);
      // The right title of the book he wasn't sure of.
      else if (askedWhich && state.photo_ask.unsure && books.length === 1 && books[0].title?.trim()) found.doing = () => retitle(user, books[0], deps, state);
      else found.doing = async () => (books.some((b) => b.title?.trim()) ? handleAdd(user, books, deps, state, { alone: lendBare })
        : { kind: 'lend', state: { ...state, picked_lend: true, ways_shown: true }, replies: [lendTip(lang)] });
    }
    else if (deps.prices && ['book_price', 'get_copy'].includes(c?.intent)) {
      const want = wantOf(c);
      const named = c.books?.length ? c.books : [{ title: c.title, author: c.author }];
      const books = meantBooks(state, named, now(deps)).slice(0, 10);
      if (state.photo_ask?.ask === 'which' && !named.some((b) => b.title?.trim())) found.doing = () => handlePhotoAsk(user, { want }, words, deps, state);
      else if (books.length) {
        found.doing = async () => {
          const known = want === 'price' ? await lookupAll(books, user, deps) : [];
          return answerAbout(user, books.map((b, i) => (b.isbn13 || !known[i] || known[i].doubtful ? b : { title: b.title, author: b.author || known[i].author, isbn13: known[i].isbn13 })), want, words, deps, state);
        };
      } else await chat();
    }
    else if (c?.intent === 'no_books') found.doing = () => noBooks(user, deps, state);
    else if (deps.doTask && c?.intent === 'remind' && deps.remindPickup) found.doing = async () => await remindPickup(user, { title: c.title || '', person: c.person || '' }, words, deps, state)
      || startTask(user, { kind: 'remind', title: c.title || '', person: c.person || '', until: '', days: 0 }, deps, state);
    else if (deps.openHandovers && deps.doTask && c?.intent === 'cancel_pickup') found.doing = async () => await cancelIfNotCollected(user, { title: c.title || '', person: c.person || '' }, words, deps, state)
      || startTask(user, { kind: 'decline', title: c.title || '', person: c.person || '' }, deps, state);
    else if (deps.doTask && TASKS.includes(c?.intent)) found.doing = () => startTask(user, { kind: c.intent, title: c.title || '', person: c.person || '', until: c.until || '', days: c.days || 0, ...(c.intent === 'remove' && recent && { recent, said: c.which?.length ? c.which.includes(0) ? { all: true } : { which: c.which } : since < HOUR && null }) }, deps, state);
    else if (deps.shelfSharing && c?.intent === 'about_sharing') found.doing = () => aboutSharing(user, deps, state);
    else if (deps.shelfSharing && SHARING.includes(c?.intent)) found.doing = () => startSharing(user, { kind: c.intent, person: c.person || '' }, deps, state);
    else if (deps.reading && READING.includes(c?.intent)) found.doing = () => handleReading(user, { ...c, kind: c.intent }, deps, state, lastRead);
    else if (deps.setWeeklyList && WEEKLY_LIST.includes(c?.intent)) found.doing = async () => ({ kind: c.intent, state, replies: [await deps.setWeeklyList({ ...user, lang }, c.intent)] });
    else if (deps.street && c?.intent === 'bookcases') found.doing = () => handleStreet(user, { place: String(c.place || '').trim().slice(0, 100) }, deps, { ...state, street: { ...(state.street || {}), ask: 'near' } }, now(deps));
    else if (deps.nearbyState && c?.intent === 'find_readers') found.doing = () => readersNearby(user, deps, state);
    else if (deps.rejoin && c?.intent === 'rejoin') found.doing = async () => ({ kind: 'rejoin', state, replies: [rejoined(lang, await deps.rejoin(user))] });
    else if (deps.nearbyState && ['share_nearby', 'stop_nearby'].includes(c?.intent)) found.doing = () => changeNearby(user, c.intent === 'share_nearby', deps, state, { sure: false });
    else if (deps.nearby && AREA.includes(c?.intent)) {
      if (c.intent === 'nearby') found.doing = () => handleNearby(user, deps, state);
      else if (c.intent === 'forget_area') found.doing = () => forgetArea(user, deps, state);
      else {
        onArea = !link;
        found.doing = () => handleArea(user, { place: String(c.place || '').trim().slice(0, 200) }, deps, state, link ? null : areaAsk);
      }
    } else if (deps.explain && c?.intent === 'about_shelf') {
      const reply = await deps.explain(words, lang).catch((e) => { console.error('agent explain', e.message); return null; });
      // Not in what he knows: it may be something they'd like him to do.
      const idea = !reply && deps.readIdea ? await handleIdea(user, words, deps, { ...state, reading: lastRead }, false) : null;
      if (reply) found.doing = () => ({ kind: 'explain', state, replies: [reply] });
      else if (idea) found.doing = () => idea;
      else await chat();
    } else if (c?.intent === 'new_subject') found.doing = () => newSubject(user, state, words);
    else if (c?.intent === 'complaint' && !expecting) found.doing = () => askExpected(user, { ...state, reading: lastRead });
    else if (deps.readIdea && c?.intent === 'suggestion') found.doing = () => handleIdea(user, words, deps, { ...state, reading: lastRead });
    else if (['complaint', 'suggestion'].includes(c?.intent)) found.doing = () => noteExpected(user, state);
    else if (deps.forgetChats && c?.intent === 'forget_chats') found.doing = () => askForget(lang, state);
    else if (c?.intent === 'unread_book' && whichUnread(user, deps, state)) found.doing = () => whichUnread(user, deps, state);
    else if (c?.intent === 'adult') found.doing = () => ({ kind: 'adult', state, replies: [notHere(lang)] });
    else if (c?.intent === 'thanks') found.doing = () => ({ kind: 'thanks', state, replies: [thanksReaction(words)] });
    else if (c?.intent === 'language') {
      const to = LANGS.includes(c.language) ? c.language : null;
      if (to) lang = state.lang = user.lang = to;
      found.doing = () => ({ kind: 'language', state, replies: [languageReply({ lang: to, sorry: !!to && to !== spoke && to === (detectLang(words) || c.written_in) }, lang)] });
    } else if (deps.addWish && WISHES.includes(c?.intent)) found.doing = () => handleWish(user, c, deps, state);
    else if (deps.mostBorrowed && c?.intent === 'popular') found.doing = () => handlePopular(user, words, deps, state);
    else if (deps.pickBooks && c?.intent === 'recommend') found.doing = () => handleRecommend(user, words, deps, state, { request: c.request?.trim().slice(0, 500) || words, onlyFriends: !!c.only_friends });
    else if (deps.pickBooks && c?.intent === 'bad_picks') {
      // Better ones at once when he knows what they're after, else he asks.
      const request = c.request?.trim().slice(0, 500);
      found.doing = async () => {
        if (!request) return askTaste(user, { ...state, reading: lastRead });
        const better = await handleRecommend(user, words, deps, state, { request }); // friends' books have just missed, so elsewhere too
        if (better.kind === 'recommend_none') return askTaste(user, { ...state, reading: lastRead });
        return { ...better, disliked: true, replies: [`${say(lang, 'Sorry about those. Let me try again.')}\n\n${better.replies[0]}`] };
      };
    }
    else if (deps.findBooks && !wanted && c?.intent === 'find_book' && (c.title || (deps.matchBooks && c.request?.trim()))) found.wanted = { title: c.title || '', author: c.author || '', about: c.request?.trim().slice(0, 500) || '' };
    else if (c?.intent === 'find_book' && !wanted && !c.title) await chat(); // "who has that?": he asks which
    else if (deps.joinByCode && c?.intent === 'browse') found.command = { type: 'books' };
    else if (deps.joinByCode && c?.intent === 'invite') {
      const name = String(c.group_name || '').trim().slice(0, 60);
      found.command = name ? { type: 'invite_group', name } : { type: 'invite' };
    }
    else if (deps.joinByCode && c?.intent === 'start_group') found.command = { type: 'start_group', name: String(c.group_name || '').trim().slice(0, 60) };
    // The answer to "What were you hoping for?" is noted, not chatted about.
    else if (['chat', 'continue', 'unread_book'].includes(c?.intent) || (c?.intent === 'other' && !looked && !expecting)) await chat();
    if (!found.doing && !found.wanted && !found.command) return false;
    ({ doing, wanted, command } = found);
    return true;
  };
  if (elsewhere) { doing = () => newSubject(user, state, written); wanted = null; }
  if (free && !command && !offerAnswer && !state.pending?.length && isAdult(said)) { doing = () => ({ kind: 'adult', state, replies: [notHere(lang)] }); wanted = null; }
  const checkAbout = !doing && asksAbout && free && !offerAnswer && (!command || command.type === 'books');
  const severalWords = said.split(/\s+/).length >= 2 || /\p{Script=Han}{4}/u.test(said);
  const unread = !doing && free && !wanted && !command && !offerAnswer && said && deps.classify && !state.pending?.length
    && !complaint && !WANTS_LINK.test(said) && !GREETING.test(said) && !HELP.test(said) && !menuChoice(said, payload) && (!known || /^never returned it$/.test(said)) && severalWords;
  // If the model fails or can't tell, the message means what it already looked like.
  const emoji = free && !command && !offerAnswer && !wanted && !state.pending?.length ? reaction(written) || (known && reaction(known.text)) : null;
  const earlier = state.heard && now(deps) - state.heard.at < HOUR ? state.heard : null;
  if (earlier && deps.classify && free && !command && !offerAnswer && !wanted && missedIt(written)) {
    const again = await understand(earlier.words, written, earlier.intent) && took !== earlier.intent;
    const inner = doing;
    if (!again) { doing = () => askExpected(user, { ...state, reading: lastRead }); wanted = command = null; }
    else if (inner) doing = async () => {
      const r = await inner();
      const [one, ...rest] = r.replies;
      const sorry = (text) => `${say(lang, 'Sorry, I missed that.')}\n\n${text}`;
      return { ...r, disliked: true, replies: [typeof one === 'string' ? sorry(one) : { ...one, text: sorry(one.text) }, ...rest] };
    };
    state.heard = null;
  } else if (unclearRemove && free) await understand(written);
  else if (lendTitle && free && !command && !offerAnswer && !wanted) {
    if (!(deps.classify && await understand(written)) && lendBare) doing = () => handleAdd(user, [readTitle(written)], deps, state, { alone: true });
  } else if (looked && !doing) { if (!await understand(written)) wanted = looked; } else if (!emoji && (checkAbout || unread)) await understand(checkAbout ? written : said === 'never returned it' ? written : said);

  // A tap on the welcome buttons, or the same words typed.
  const choice = !images.length && !command && !onTask && !onReading && !doing ? menuChoice(said, payload) : null;
  if (choice) wanted = null;

  // Asked where they are after using a friend's link, they wrote about something else. They're
  // connected first, so the answer can have their friend's books in it.
  if (areaAsk?.then === 'join' && !areaSaid && !onArea && command?.type !== 'join') link = await deps.joinByCode(user, areaAsk.code);
  if (link?.undo) state.last_join = link.undo;

  let out;
  if (deposit) out = deposit;
  else if (complaint && !onTask && !doing && rejectsGuess(user, state)) out = rejectsGuess(user, state);
  else if (complaint && !onTask && !doing) out = expecting ? noteExpected(user, state) : askExpected(user, { ...state, reading: lastRead });
  else if (choice === 'dewey:find') out = await findIntro(user, deps, { ...state, offer: null, picked_find: true });
  else if (choice === 'dewey:lend') out = { state: { ...state, offer: null, picked_lend: true, ways_shown: true }, replies: [lendTip(lang)] };
  else if (onTask) out = await answerTask(user, onTask, deps, { ...state, task });
  else if (onReading) out = await handleReading(user, onReading, deps, state, lastRead);
  else if (doing) out = await doing();
  else if (command) out = await handleCommand(user, command, deps, state, { isNew });
  else if (!isNew && state.updated_at && GREETING.test(said) && !state.pending?.length && !images.length && !wanted) {
    out = await greetAgain(user, deps, state, longBreak(state.updated_at, deps.now?.().getTime()));
    if (deps.signInLink) out = offerWebsite(out, text, lang, now(deps));
  }
  else if ((isNew || (GREETING.test(said) && !state.pending?.length)) && !images.length && !wanted) out = await mapWelcome(user, deps, state) || { state: { ...state, reading: { ask: 'start' } }, kind: 'hello', replies: [welcome(lang)] };
  else if (images.length) {
    const quota = deps.usePhotoScans ? await deps.usePhotoScans(user, images.length) : { ok: true };
    const next = { ...state, offer: null, browse: null, naming_group: false };
    // One photo from someone whose book is waiting to be picked up may show where it is.
    let seeing = deps;
    const handleSpot = async () => {
      if (images.length !== 1 || forShelf || isbnAsk || !deps.keepPhoto || !deps.openHandovers) return null;
      const open = await deps.openHandovers(user);
      if (!open.some((h) => h.role === 'lender')) return null;
      const seen = await seeing.identify(images[0]);
      seeing = { ...deps, identify: async () => seen };
      return isSpot(seen, said, open) ? spotPhoto(user, seen.image || images[0], said, null, open, deps, next).catch((e) => { console.error('agent spot', e.message); return null; }) : null;
    };
    // The front cover he asked for.
    const handleCover = async () => {
      if (images.length !== 1 || !coverAsk || isbnAsk || /[\d?？؟]/.test(said) || !deps.photoCover) return null;
      const seen = await seeing.identify(images[0]);
      seeing = { ...deps, identify: async () => seen };
      return handleCoverPhoto(user, images[0], seen, deps, next);
    };
    // The sticker in a book, or the book for the sticker they sent before.
    const handleSticker = async () => {
      if (!deps.street?.codesIn || isbnAsk) return null;
      const memo = new Map();
      seeing = { ...deps, identify: (image) => { if (!memo.has(image)) memo.set(image, deps.identify(image)); return memo.get(image); } };
      return handleStickerPhoto(user, images, seeing, next, now(deps));
    };
    // He asked for photos, or about a book, so a book without words is his answer.
    const wantsPhotos = lendAsk || share || nearAsk || lastRead || coverAsk?.last || fix || now(deps) - (state.photos_asked || 0) < 24 * HOUR || (!state.photographed && (state.ways_shown || state.picked_lend));
    // What they wrote with it, read once.
    let reading = null;
    const caption = () => (reading ||= deps.classify(said, '', [], null, false, 0, '', ['']).catch((e) => { console.error('agent classify', e.message); return null; }));
    // "What's it worth?" under a photo, or one book without a word (photoAsk.js).
    const handleAsk = async () => {
      if (isbnAsk || forShelf) return null;
      const memo = new Map();
      const { identify } = seeing;
      seeing = { ...seeing, identify: (image) => { if (!memo.has(image)) memo.set(image, identify(image)); return memo.get(image); } };
      const want = said ? deps.classify && deps.prices && /\p{L}/u.test(said) ? wantOf(await caption()) : null : albumWant(state, now(deps));
      if (want) return answerPhoto(user, images, want, said, seeing, next);
      if (!deps.prices || said || images.length !== 1 || wantsPhotos || addingNow(state, now(deps))) return null;
      return await nextInRow(user, images[0], seeing, next) || askFirst(user, images, seeing, next);
    };
    const captioned = () => (reading ? { classify: (words, ...more) => (words === said ? caption() : deps.classify(words, ...more)) } : {});
    out = quota.ok
      ? await handleSticker() || await handleCover() || await handleSpot() || await handleAsk() || await handleImages(user, images, said, { ...seeing, ...captioned(), addedBefore }, next, lastRead, isbnAsk)
      : { state, replies: [scanLimitReply(user, quota.limit)] };
    // "Here's the book I'm lending Dana", under a photo of it: he asks for a yes, as when it's only words.
    if (quota.ok) out.state = { ...out.state, photographed: true, photos_asked: 0, ...(wantsPhotos && out.added && { adding: { at: now(deps), n: 2 } }) };
    const shownNow = out.state.photo_book !== state.photo_book && out.state.photo_book;
    if (shownNow && images.length === 1 && LENDING.test(said) && deps.classify && deps.doTask && !out.state.pending?.length && !out.state.isbn_ask) {
      const c = await caption();
      if (c?.intent === 'lend') {
        const r = await startTask(user, { kind: 'lend', title: shownNow.title, person: c.person || '', until: c.until || '', days: c.days || 0 }, deps, out.state);
        out = { ...out, state: r.state, replies: addLine(out.replies, r.replies[0]) };
      }
    }
  }
  else if (offerAnswer) out = addAfter(user, offerAnswer, await handleOffer(user, offerAnswer, deps, state), now(deps));
  else if (wanted) out = await handleFind(user, wanted, deps, state, written);
  else if (WANTS_LINK.test(said) && deps.signInLink) {
    out = { state, kind: 'link', replies: [say(lang, "Here's your shelf on the web (the link signs you in, so don't share it): {url}", { url: await deps.signInLink(user) })] };
  } else if (emoji) out = { state: { ...state, reading: lastRead?.challenge || lastRead?.ask === 'page' ? lastRead : null }, kind: 'thanks', replies: [emoji] };
  else if (said && (state.pending?.length || state.recent_dupes?.length)) out = await handleConfirmation(user, written, deps, state);
  else if (audio && !heard) out = { state, kind: 'unheard', replies: [say(lang, "Sorry, I couldn't make out that voice note. Try again, or type it.")] };
  else if (!said || HELP.test(said)) out = { state, kind: 'help', replies: [help(lang, !!deps.doTask)] };
  else out = { state, kind: 'unclear', replies: [notFollowed(lang)] };
  // Not an answer about the photo after all.
  if (out.kind === 'unclear' && !understood && !known && deps.classify && (severalWords || deps.converse) && await understand(written)) {
    out = doing ? await doing() : command ? await handleCommand(user, command, deps, state, { isNew }) : await handleFind(user, wanted, deps, state, written);
  }
  if (out.kind === 'underage') {
    await deps.saveState(user, { ...state, underage: true, updated_at: new Date().toISOString() });
    if (deps.record) await deps.record(user, { kind: 'underage' });
    return { replies: out.replies, underage: true };
  }
  // Their answer to "What were you hoping for?", when it isn't something he can do.
  if (out.kind === 'unclear' && expecting) out = noteExpected(user, out.state, said);
  // What this message led to, for getting better (learn.js). handleFind, handleOffer
  // and handleConfirmation say so themselves.
  const kind = out.kind || (deposit ? 'deposit' : choice ? choice.replace('dewey:', '') : command ? command.type : images.length ? 'photo'
    : state.pending?.length || state.recent_dupes?.length ? 'confirm' : 'chat');
  // They wrote more while he was thinking: the next message is answered together with this one (turns.js).
  if (next && !isNew && out.kind && await next(out.kind)) return { replies: [], joined: true };
  const added = !!out.added;
  if (added) out.state = { ...out.state, adding: { at: now(deps), n: Number(out.added) + (addingNow(out.state, now(deps), 1) ? out.state.adding.n : 0) } };
  if (lendAsk && !out.state.lend_ask) out.state.lend_ask = stillAsking(lendAsk, kind, now(deps));
  const answer = out.replies;
  const sent = newBooks.length ? await sendHeld(user, deps, out.state) : null;
  if (sent?.line) out = { ...out, state: sent.state, replies: addNews(out.replies, sent.line) };
  // A book for them to borrow, unless something here needs an answer. Before the photo of a cover he'd ask
  // for, which can wait, except when they've just sent that cover.
  const borrow = out.added && !sent?.line && !out.state.pending?.length && !out.state.isbn_ask && !(images.length && out.state.unread_photo) && !asksSomething(out.replies.at(-1))
    && !(out.front && newBooks.some((b) => !b.cover_image)) ? await suggestOne(user, newBooks, deps, out.state) : null;
  if (borrow) out = { ...out, suggest: 'offered', list_tip: false, state: borrow.state, replies: addLine(out.replies, borrow.line) };
  const covers = askForCovers(user, newBooks, deps, out.state, !!borrow || !!out.state.pending?.length || !!out.state.isbn_ask || (!!images.length && !!out.state.unread_photo) || asksSomething(out.replies.at(-1)), out.front);
  out = { ...out, state: covers.state, ...(covers.line && { replies: addLine(out.replies, covers.line) }) };
  if (covers.line) await deps.coversAsked?.(covers.asked);
  // One tip at most, in the same message, and only while they're getting started.
  const starting = (out.owned ?? 0) <= FEW_BOOKS;
  if (out.list_tip && !covers.line) out = { ...out, photo_tip: true, state: { ...out.state, ...saidListTip(deps) }, replies: addLine(out.replies, listTip(lang)) };
  else if (out.added && !borrow && !out.state.pending?.length && !covers.line && !sent?.line) {
    const nudge = inviteNudge(user, deps, out.state);
    const near = await nearNudge(user, deps, out.state, now(deps));
    if (near) out = withMap({ state: near.state, replies: addLine(out.replies, near.line) });
    else if (starting && out.state.more_tip && !images.length) out = { ...out, photo_tip: true, state: { ...out.state, more_tip: false }, replies: addLine(out.replies, say(lang, 'Got more? Send me one photo: up to 10 covers or backs, or a whole shelf by its spines.')) };
    else if (nudge) out = { state: { ...out.state, invite_nudged: true }, replies: addLine(out.replies, nudge) };
    else if (starting && out.state.picked_lend && !out.state.picked_find && !out.state.offered_find) out = { state: { ...out.state, offered_find: true }, replies: addLine(out.replies, offerFind(lang)) };
  }
  const again = typeof out.replies.at(-1) === 'string' && !asksSomething(out.replies.at(-1)) && nearAgain(lang, nearAsk, written, out);
  if (again) out = { ...out, state: again.state, replies: addLine(out.replies, again.line) };
  // They asked someone for a book: now he asks for one of theirs, once, unless they have
  // books here already.
  let tipped = false;
  const newcomer = !!deps.nearbyState && newHere(user, out.state, now(deps));
  if (out.asked && !out.state.asked_waiting) {
    const books = deps.existingBooks ? await deps.existingBooks(user) : [];
    if (!books.length) {
      out = { ...out, photo_tip: true, state: { ...out.state, asked_waiting: true, awaiting_title: false, ...askingTitle(now(deps)) }, replies: addLine(out.replies, askWhileWaiting(lang, out.from_group)) };
      tipped = true;
    }
  }
  if (link?.kind === 'friend' && !link.already) {
    out.replies = addLine(out.replies, say(lang, 'You and {name} are now connected, so you can see each other\'s books. Reply "undo" if that\'s a mistake.', { name: link.name }));
  } else if (deps.myArea && !tipped && !out.state.area_asked && !out.state.area_ask
    && (ASK_TOWN.includes(kind) || (ASK_NEW.includes(kind) && newcomer && typeof out.replies.at(-1) === 'string' && !asksSomething(out.replies.at(-1)))) && !(await deps.myArea(user))) {
    // Once, to people he hasn't asked. Someone new gets the map after it.
    const ask = newcomer
      ? say(lang, 'By the way, what neighborhood or town are you in? Then I can show you the map of shelves near you.')
      : say(lang, 'By the way, what neighborhood or town are you in? Then I can leave out books that are too far away.');
    out = { ...out, state: { ...out.state, area_asked: true, area_ask: { then: newcomer ? 'map' : null } }, replies: [`${typeof out.replies[0] === 'string' ? out.replies[0] : ''}\n\n${ask}`, ...out.replies.slice(1)] };
  }
  if (fix && (images.length || state.pending?.length)) {
    out = await afterPhoto(user, out, deps, now(deps));
    if (out.ask) out.replies = addLine(out.replies, out.ask);
  }
  // More photos after his suggestion: it still stands, unless he's asking about these.
  if (standing && images.length && !out.state.offer && !out.state.pending?.length && !waitingShelf(out.state, now(deps)) && !out.state.photo_ask?.ask && !asksSomething(out.replies.at(-1))) out.state = { ...out.state, offer: standing };
  if (out.photo_tip) out = showWays(out);
  if (out.photo_tip || kind === 'lend') out.state = { ...out.state, photos_asked: now(deps) };
  out.state = noteTurn(out.state, out.words ?? written, kind, deps.now?.().getTime());
  await deps.saveState(user, { ...out.state, updated_at: (deps.now?.() || new Date()).toISOString() });
  if (deps.record && kind !== 'forgot') {
    await deps.record(user, { kind: out.disliked ? 'complaint' : kind, text: out.words ?? written, wanted: out.idea || (kind === 'find_none' ? wanted?.title : ''), photos: images.length, voice: !!audio, replies: out.hush ? [] : out.replies, ...(out.shelf && { shelf: out.shelf }), suggest: out.suggest });
    if (added) await deps.record(user, { kind: 'added_books' });
  }
  // After the record, so whose books they are stays out of what he remembers of small talk.
  const roomy = out.replies === answer && !isNew && !link && out.state.site_offered === state.site_offered;
  if (roomy && deps.missedBooks) out.replies = await addMissed(out, kind, user, deps);
  if (!heard) return { replies: out.replies };
  const [first, ...more] = out.replies;
  const prefix = say(lang, '(Heard: "{heard}")', { heard });
  if (first?.image && first.text && first.text.length + prefix.length < 1000) return { replies: [{ ...first, text: `${prefix}\n\n${first.text}` }, ...more] };
  return { replies: [typeof first === 'string' ? `${prefix}\n\n${first}` : prefix, ...(typeof first === 'string' ? [] : [first]), ...more] };
}
