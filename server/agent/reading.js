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
//   now() -> optional; the time, for tests
//   nudge(user), setNudge(user, nudge or null) -> the reading reminder (shared/nudges.ts)
//   week(user), setWeek(user, { zone } or null) -> the weekly summary (week.js)
//   findEdition(user, { title, author }) -> { title, author, pages, cover_image } or null
//   myBooks(user), borrowedBooks(user)   as in about.js
//   addBooks(user, books), existingBooks(user)   as in conversation.js, for a book sent as a photo

import { cheer, seeOff } from './cheer.js';
import { findOnShelf, titlesAgree } from './conversation.js';
import { untitled, whichBook } from './isbnTalk.js';
import { validIsbn } from './isbn.js';
import { newNudge, readTime, saysDaily, sureZone, timeText, weekTime, zoneAt, zoneOf } from '../shared/nudges.js';
import { say, sayN } from './lang.js';
import { NO, YES, byTitle } from './tasks.js';
import { weekLines } from './week.js';

export const READING = ['reading', 'finished', 'stop_reading', 'my_reading', 'read_now', 'nudge', 'stop_nudge', 'no_reading', 'my_week', 'week_on', 'week_off'];
const ACTION = { reading: 'update', finished: 'finish', stop_reading: 'stop' };

const PAGE = /^(?:(?:ok|okay|hi|hey)[\s,]+)?(?:(?:i'?m|i am|im|אני)\s+)?(?:now\s+)?(?:(?:up\s+to|on|at|got\s+to|reached)\s+)?(?:page|pg?\.?|ב?עמוד|ב?עמ['׳]?)\s*(\d{1,5})(?:\s+(?:now|today|עכשיו|היום))?[\s.!]*$/i;
const NUMBER = /^(\d{1,5})[\s.!]*$/;
const FINISHED = /^(?:(?:i\s+|i['’]?m\s+|i['’]ve\s+)?(?:just\s+)?(?:finished|done reading)(?:\s+(?:it|the book|reading))?|סיימתי(?:\s+(?:אותו|את הספר|לקרוא))?)[\s.!🎉]*$/i;
// The question that starts someone off with Dewey. A photo of the book answers it, with the
// page as its caption or in the next message.
export const OPENER = "What book are you reading? Text me the title or a photo.";
// Said after "no, thank you", and by the buttons on a check-in (alerts.js).
export const stoppedAsking = (lang) => say(lang, 'OK, I won\'t ask about your reading any more. If you change your mind, text "check in with me".');
export const nextTime = (lang) => say(lang, "No problem! There's always tomorrow 🐛📖");
const NOTHING = /^(?:nothing|none|nope|skip|כלום|שום דבר)[\s.!]*$/i;
const READ_NOW = /^(?:(?:let'?s\s+)?read(?:ing)?(?:\s+(?:for\s+)?(?:5|five)\s+min(?:ute)?s?)?|(?:5|five)\s+min(?:ute)?s?|(?:reading\s+)?challenge|(?:לקרוא\s+)?(?:5|חמש)\s+דקות|אתגר(?:\s+קריאה)?)[\s.!]*$/i;
const STOP_NUDGE = /^(?:stop|cancel|no more|turn off)\s+(?:the\s+|my\s+)?(?:daily\s+|reading\s+)*(?:reminders?|check(?:ing)?-?\s?ins?)[\s.!]*$|^(?:להפסיק|הפסיקו|תפסיק|בלי|לבטל)\s+(?:את\s+)?ה?תזכורות[\s.!]*$/i;
// Answers to "Did you read today?" and to "Would you like me to check in?", in a few words.
const NOT_TODAY = /didn['’]?t|did not|haven['’]?t|\bnot (?:today|yet|really)\b|\blater\b|\btomorrow\b|\btoo busy\b|לא (?:היום|קראתי|הספקתי)|עדיין לא|עוד לא|מחר|אחר כך/i;
const SAYS_YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|please|of course|absolutely|definitely|why not|sounds good|כן|בטח|ברור|סבבה|אשמח|בשמחה)(?=$|[\s,.!])/i;
const SAYS_NO = /^(?:no|nope|nah|not now|not interested|לא)(?=$|[\s,.!])/i;
// Anything longer that begins with "no" goes to the model: it may only mean "not today".
const NO_MORE = /^(?:no|nope|nah|לא)[\s,.!]+(?:thanks|thank you|thank u|thx|more|please stop|stop|i['’]?m good|תודה)/i;
const CHECK_IN = /^(?:please\s+)?(?:check\s+in(?:\s+(?:with|on)\s+me)?|(?:start|turn on)\s+(?:the\s+|my\s+)?(?:daily\s+)?check-?\s?ins?)(?:\s+(?:every day|daily|again))?[\s.!]*$|^(?:תשאל|תשאלו|לשאול|שאל) אותי (?:בכל|כל) יום[\s.!]*$/i;
// Without "am", "pm" or minutes, a number after these questions is more likely a page.
const CLOCK = /\d\s*(?:[:.]\s*\d\d|h\b|[点點时時]|uhr|o['’]?clock|[ap]\.?\s?m\b)/i;
const CHECK_IN_AT = 20 * 60; // 8 pm, until they choose another time
const STOP_WEEK = /^(?:stop|cancel|no more|turn off)\s+(?:the\s+|my\s+)?weekly\s+(?:reading\s+)?(?:summary|summaries|updates?|progress|reports?)[\s.!]*$|^(?:להפסיק|תפסיק|בלי|לבטל)\s+(?:את\s+)?ה?סיכום\s+ה?שבועי[\s.!]*$/i;
// "Done", after the 5 minutes: not the whole book.
const DONE = /^(?:(?:i\s+|i['’]?m\s+|i['’]ve\s+)?(?:just\s+)?(?:done|finished|read)(?:\s+(?:it|reading))?|did it|סיימתי|קראתי|עשיתי)[\s.!🎉]*$/i;
const MOST = 9;
const HOUR = 3600000;

const short = (t) => String(t).split(':')[0].trim();
const lines = (...l) => l.filter(Boolean).join('\n');

// " Dana", for after "Hi", or nothing: some WhatsApp names are a number, an address or an emoji.
export function firstName(user) {
  const [name = ''] = String(user.full_name || '').trim().split(/\s+/);
  return /\p{L}/u.test(name) && !/[\d@]/.test(name) ? ` ${name}` : '';
}

// "Hi" from someone he has talked with before: he picks up at their book, or asks for one.
// `fresh`, after hours away: he only asks how he can help.
export async function greetAgain(user, deps, state, fresh = false) {
  const { lang } = user;
  const { reading = [] } = deps.reading ? await deps.reading(user).catch((e) => { console.error('agent greet', e.message); return {}; }) : {};
  const [b] = reading;
  const hi = say(lang, 'Hi{name}! 🤓', { name: firstName(user) });
  if (fresh) {
    const help = b ? "How can I help? Borrow a book, share one, or tell me what page you're on." : "How can I help? Borrow a book, share one, or tell me what you're reading.";
    return { kind: 'hello', state: { ...state, opener_due: false, reading: b ? { id: b.id, book_id: b.book_id, ask: 'page', at: Date.now() } : null }, replies: [`${hi} ${say(lang, help)}`] };
  }
  if (!b) return { kind: 'hello', state: { ...state, opener_due: false, reading: { ask: 'start' } }, replies: [`${hi} ${say(lang, OPENER)}`] };
  const words = [hi, say(lang, "How's {title} going?", { title: short(b.title) }), b.page ? say(lang, 'You were on page {page}.', { page: b.page }) : say(lang, 'What page are you on?')];
  return { kind: 'hello', state: { ...state, reading: { id: b.id, book_id: b.book_id, ask: 'page', at: Date.now() } }, replies: [words.join(' ')] };
}

// A short answer about their book, or null. `last` is state.reading: what was asked, or
// just the book we last talked about. `other`: it already means something else.
export function readReading(text, last, other = false, now = Date.now()) {
  const t = String(text || '').trim();
  const page = Number(t.match(PAGE)?.[1]);
  if (page) return { kind: 'reading', page };
  if (STOP_NUDGE.test(t)) return { kind: 'stop_nudge' };
  if (STOP_WEEK.test(t)) return { kind: 'week_off' };
  if (last?.ask === 'week' && YES.test(t)) return { kind: 'week_on' };
  if (CHECK_IN.test(t)) return { kind: 'nudge', daily: true };
  const words = t.length <= 60 && !/\d/.test(t);
  // "Did you read today?": "no, thank you" ends the check-ins, "not today" doesn't.
  if (last?.checkin && words) {
    if (NOT_TODAY.test(t)) return { kind: 'no_reading' };
    if (NO.test(t) || NO_MORE.test(t)) return { kind: 'stop_nudge' };
    if (YES.test(t) || SAYS_YES.test(t)) return { kind: last.id ? 'done' : 'read_now' };
  }
  if (last?.challenge && DONE.test(t)) return { kind: 'done' };
  if (last?.challenge && YES.test(t)) return { kind: 'ok' };
  if (FINISHED.test(t)) return { kind: 'finished' };
  if (READ_NOW.test(t) && !['title', 'start'].includes(last?.ask)) return { kind: 'read_now' };
  if (last?.ask === 'nudge' && last.daily && (last.offer || last.set)) {
    if (CLOCK.test(t) && readTime(t) != null) return { kind: 'nudge', at: readTime(t), daily: true };
    if (last.offer && words && (YES.test(t) || SAYS_YES.test(t))) return { kind: 'nudge', daily: true };
    if (last.offer && words && (NO.test(t) || SAYS_NO.test(t))) return { no: true };
  } else if (last?.ask === 'nudge') {
    const daily = !!last.daily || saysDaily(t);
    const at = readTime(t);
    if (at != null) return { kind: 'nudge', at, daily };
    if (YES.test(t) || saysDaily(t)) return { kind: 'nudge', daily };
  }
  if (last?.ask === 'clock') {
    const clock = readTime(t, null);
    if (clock != null) return { kind: 'nudge', at: last.time, daily: last.daily, clock };
  }
  if (!last) return null;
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
  if (last.ask === 'title' && !other && !/\bpage \d|עמוד \d/i.test(t) && t.length <= 120 && !/[?？؟]/.test(t)) return { ...last.asked, title: t.replace(/[.!]+$/, '') };
  return null;
}

// "Sapiens: page 120 of 464 (26%)"
function place(b, lang) {
  const vars = { title: short(b.title), page: b.page, pages: b.pages, percent: b.percent };
  return !b.page ? vars.title : b.pages ? say(lang, '{title}: page {page} of {pages} ({percent}%)', vars) : say(lang, '{title}: page {page}', vars);
}
const inARow = (n, lang) => (n > 1 ? say(lang, '🔥 {count} days in a row.', { count: n }) : '');

export async function handleReading(user, asked, deps, before, last = null) {
  const { lang } = user;
  const state = { ...before, offer: null, browse: null, reading: null };
  const out = (reading, ...reply) => ({ kind: 'reading', state: { ...state, reading: reading && { ...reading, at: Date.now() } }, replies: [lines(...reply)] });
  // Off they go to read, the first time they start a book with Dewey. Only then: it gets old.
  const urge = !before.challenged && say(lang, 'Now read for 5 minutes and tell me what page you get to.');
  const readOn = (b) => ({ id: b.id, book_id: b.book_id, ask: 'page', challenge: true });
  const urged = (b) => { state.challenged = true; return readOn(b); };
  // Reading nothing: here's what else he does.
  if (asked.no && last?.ask === 'start') return out(null, `${say(lang, 'No problem!')} ${say(lang, 'Reply "find" to look for a book, or "lend" to share yours.')}`);
  if (asked.no && last?.offer) return out(urge ? urged(last) : null, `${say(lang, 'No problem!')} ${urge || ''}`.trim());
  if (asked.no) return last?.ask === 'own' && last.fresh && urge ? out(urged(last), urge) : out(null, say(lang, "OK, I'll leave it as it is."));
  const { kind, title = '', author = '' } = asked;
  // We read the photo wrong: forget that book.
  if (last?.ask === 'page' && last.edition && kind === 'reading' && (asked.wrong || (title && !byTitle(title, [last.edition]).length))) {
    await deps.saveReading(user, { action: 'stop', id: last.id });
    if (asked.wrong) return out({ ask: 'title', asked: { kind } }, say(lang, 'Which book? Tell me its title.'));
  }
  if (kind === 'stop_nudge') {
    await deps.setNudge(user, null);
    return out(null, stoppedAsking(lang));
  }
  if (kind === 'no_reading') {
    const nudge = deps.nudge && await deps.nudge(user);
    if (nudge?.missed) await deps.setNudge(user, { ...nudge, missed: 0 }); // they answered
    return out(last?.id ? { id: last.id, book_id: last.book_id } : null, nextTime(lang));
  }
  if (kind === 'week_off') {
    await deps.setWeek(user, null);
    return out(null, say(lang, 'OK, no more weekly summary. Ask me any time how much you read.'));
  }
  if (kind === 'ok') return out(last, '👍');
  if (kind === 'done') return out({ ...last, ask: 'finish', challenge: false, checkin: false }, say(lang, 'Nice! What page did you get to? Or did you finish the whole book?'));
  const { reading, streak, week } = await deps.reading(user);
  if (kind === 'week_on') {
    if (await deps.setWeek(user, { zone: zoneOf(user) }) === 'stopped') return out(null, say(lang, "You turned off messages from me, so I can't send it. Text START to turn them back on, then ask me again."));
    return out(null, say(lang, '✓ Every Sunday at {time} I\'ll send you how much you read that week. If you didn\'t read, I\'ll leave you alone. To stop, text "stop weekly summary".', { time: weekTime(lang) }));
  }
  if (kind === 'nudge') {
    const now = await deps.nudge(user);
    const daily = !!(asked.daily || now?.daily);
    const at = asked.at ?? (asked.time ? readTime(asked.time.replace(/^(\d):/, '0$1:')) : null) ?? (asked.daily ? now?.at ?? CHECK_IN_AT : null);
    if (at == null) return out({ ask: 'nudge', daily }, say(lang, 'What time should I remind you to read? For example, 8 pm.'));
    const zone = asked.clock != null ? zoneAt(asked.clock, user) : sureZone({ ...user, reading_nudge: now });
    if (!zone) return out({ ask: 'clock', time: at, daily }, say(lang, 'What time is it where you are now?'));
    const nudge = newNudge(at, zone, daily);
    if (await deps.setNudge(user, nudge) === 'stopped') return out(null, say(lang, "You turned off messages from me, so I can't remind you. Text START to turn them back on, then ask me again."));
    const time = { time: timeText(nudge.at, lang) };
    return out(!reading.length ? { ask: 'start' } : nudge.daily ? { ask: 'nudge', daily: true, set: true } : null, nudge.daily
      ? say(lang, '✓ I\'ll check in every day at {time}, unless you\'ve already told me your page. Tell me if another time is better. To stop, say "no, thank you" when I ask, or text "stop reminders".', time)
      : say(lang, '✓ If a few days go by without reading, I\'ll nudge you at {time}. To stop, text "stop reminders".', time),
      !reading.length && say(lang, OPENER));
  }
  if (kind === 'read_now') {
    const named = title ? byTitle(title, reading) : [];
    if (title && !named.length) return handleReading(user, { ...asked, kind: 'reading' }, deps, before, last);
    const b = named[0] || reading.find((x) => last?.id && x.id === last.id) || reading[0];
    if (!b) return out({ ask: 'start' }, say(lang, OPENER));
    return out(readOn(b), say(lang, '⏱️ Read {title} for 5 minutes, then tell me what page you get to.', { title: short(b.title) }));
  }
  if (kind === 'own') {
    const { added } = await deps.addBooks(user, [last.edition]);
    const mine = added.length ? byTitle(last.edition.title, await deps.existingBooks(user))[0] : null;
    if (!mine) return out(null, say(lang, "Sorry, that didn't work. Try again in a minute."));
    await deps.saveReading(user, { action: 'update', id: last.id, book_id: mine.id });
    const here = { id: last.id, book_id: mine.id };
    return out(last.fresh && urge ? urged(here) : here, say(lang, '✓ Added {titles}.', { titles: short(mine.title) }), say(lang, "It's marked as reading on your shelf, so nobody asks for it."), last.fresh && urge);
  }
  const none = () => out({ ask: 'title', asked: { kind: 'reading' } }, say(lang, "You haven't told me what you're reading yet. What's the title?"));

  if (kind === 'my_week') {
    if (!week?.days && !week?.before && !reading.length) return none();
    // Offered once. After that they can ask.
    const offer = week.days > 0 && !!deps.week && !before.week_offered && !(await deps.week(user));
    if (offer) state.week_offered = true;
    return out(offer ? { ask: 'week' } : null,
      week.days ? weekLines(week, streak, lang) : say(lang, "📊 No reading in the last 7 days. It's never too late to pick up a book 🐛📖"),
      offer && say(lang, 'Want this every Sunday? Just say yes.'));
  }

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
    action: ACTION[kind], id: book.id || '', book_id: book.book_id || '', title: book.title, author: book.author, cover_image: book.cover_image || asked.edition?.cover_image,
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
  // Just started: once Dewey knows their page, he sends them off to read.
  const fresh = r.started || (last?.id === item.id && !!last.fresh);
  const here = { id: item.id, book_id: item.book_id, ...(edition && { edition }), ...(fresh && { fresh }) };
  if (!item.page) return out({ ...here, ask: 'page' }, say(lang, "📖 You're reading {title}. What page are you on?", name), marked);

  const total = !item.pages && (r.outgrown
    ? say(lang, 'I thought it had {pages} pages. How many does yours have?', { pages: r.outgrown })
    : r.started && say(lang, 'How many pages does it have?'));
  const atEnd = item.pages && item.page >= item.pages;
  if (r.gained > 0) state.cheers = (state.cheers || 0) + 1;
  const free = !total && !atEnd && !edition;
  // Their book and page are in: offer to check in every day, once.
  const offer = free && (fresh || r.gained > 0) && !!deps.nudge && !before.checkin_offered && !(await deps.nudge(user));
  if (offer) state.checkin_offered = true;
  const send = free && fresh && urge && !offer;
  const bye = free && !send && !offer && seeOff(user, item.page, deps.now?.());
  return out(send ? urged(here) : { ...here, ...(total ? { ask: 'total', page: item.page } : atEnd ? { ask: 'finish' } : edition ? { ask: 'own' } : offer ? { ask: 'nudge', daily: true, offer: true } : {}) },
    r.gained > 0 && cheer(state.cheers - 1, r.gained, lang),
    `📖 ${place(item, lang)}`,
    [r.first_today && inARow(r.streak, lang), bye].filter(Boolean).join(' '),
    marked, total,
    atEnd && say(lang, 'Did you finish it?'),
    edition && !total && !atEnd && say(lang, 'Is it your own copy? I can put it on your shelf.'),
    send && urge,
    offer && say(lang, 'Would you like me to check in with you every day and ask how your reading went? Just say yes or no.'));
}

// "Add it to my library", in the caption of a photo of the book they're reading.
const TO_SHELF = /\badd\b.*\b(?:library|shelf|books|collection)\b|(?:תוסיף|הוסף|להוסיף).*(?:ספרייה|ספריה|מדף|ספרים)/is;

// Is this photo the book they're reading? { page } when it is: they were asked for it, or
// the caption says so.
export async function readingPhoto(caption, last, deps) {
  if (['start', 'title'].includes(last?.ask) && [undefined, 'reading'].includes(last.asked?.kind)) {
    const n = Number(caption.match(NUMBER)?.[1]);
    return { page: readReading(caption, null)?.page || n || last.asked?.page || 0, shelf: TO_SHELF.test(caption) };
  }
  const said = readReading(caption, null);
  if (said?.page) return { page: said.page };
  if (!deps.classify || !/\s/.test(caption)) return null;
  const c = await deps.classify(caption).catch((e) => { console.error('agent classify', e.message); return null; });
  return c?.intent === 'reading' ? { page: c.page || 0, pages: c.pages || 0, percent: c.percent || 0, shelf: !!c.add_to_shelf || TO_SHELF.test(caption) } : null;
}

// `match` finds the one book in the photo in the catalogue, or null. `image` is the photo,
// for a cover when there's none (covers.js).
export async function handleReadingPhoto(user, { shelf, ...asked }, guess, match, deps, state, last, image = null) {
  const found = match && (match.via === 'isbn' || titlesAgree(guess.title, match.title)) ? match : null;
  const edition = found || (!untitled(guess) ? { title: guess.title, author: guess.author, ...(validIsbn(guess.isbn) ? { isbn13: guess.isbn } : { needs_isbn: true }) } : null);
  if (!edition) {
    return { kind: 'reading', state: { ...state, reading: { ask: 'title', asked: { kind: 'reading', ...asked }, at: Date.now() } }, replies: [validIsbn(guess?.isbn) ? whichBook(user, guess.isbn, {}).replies[0] : say(user.lang, 'Which book? Tell me its title.')] };
  }
  const mine = deps.existingBooks ? findOnShelf(edition, await deps.existingBooks(user)) : null;
  if (!edition.cover_image && deps.coverFor) {
    const [now] = byTitle(edition.title, (await deps.reading(user)).reading);
    if (!mine?.cover_image && !now?.cover_image) edition.cover_image = await deps.coverFor(user, edition, image) || undefined;
  }
  const reading = { kind: 'reading', ...asked, title: edition.title, author: edition.author, edition };
  if (!shelf || mine) return handleReading(user, reading, deps, state, last);
  // Onto their shelf first, so the page goes with their own copy.
  const { added } = await deps.addBooks(user, [edition]);
  const out = await handleReading(user, reading, deps, state, last);
  if (!added.length) return out;
  const [first, ...more] = out.replies;
  return { ...out, replies: [lines(say(user.lang, '✓ Added {titles}.', { titles: short(edition.title) }), first), ...more] };
}
