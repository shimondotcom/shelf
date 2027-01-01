// A photo of a whole shelf, read from the spines (spines.js). A spine has no ISBN and there can be
// dozens, so nothing is added until they answer one numbered list (Shimon, December 2026).
//
//   state.shelf -> { at, last, books: [{ title, author, sure, match }] }: the list waiting for an answer.
//     Photos sent one after another make one list, numbered on. last: the list was the last thing
//     he said, so any yes or no is about it.
//
// One answer is enough: "5 is Dune" or "3 no" changes that and adds all the others (Shimon's first
// tester, December 2026: with 22 books, one fix felt like confirming the other 21 by hand). The
// numbers keep working for a day after that (state.last_added, with n: the number on the list).
//
// What was read, left out and corrected is kept as numbers with the chat (learn.js), for the
// admin page (deweyReport.ts).
import { findOnShelf, justAdded, pickMatch, shelfCount, tidy, cleanAuthor } from './conversation.js';
import { findCover } from './covers.js';
import { warm } from './cheer.js';
import { same } from './spines.js';
import { say, sayN } from './lang.js';
import { nearly, takeBack } from './tasks.js';
import { reaction } from './react.js';
import { readTakeBack } from './takeBack.js';
import { parseConfirmation } from './parse.js';
import { toEnglish } from './words.js';

const HOUR = 3600000;
const WAITS = 72 * HOUR;
const MOST = 80; // on one list
const LONGEST = 1500; // letters in one message: WhatsApp takes 1,600
const now = (deps) => (deps.now?.() || new Date()).getTime();

const short = (t) => {
  const main = String(t || '').split(/[:(]/)[0].trim() || String(t || '');
  return main.length > 45 ? `${main.slice(0, 42).replace(/\s+\S*$/, '')}…` : main;
};
const plain = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Which volume of a set a title says it is: its numbers, "part two", "חלק ב".
const volume = (s) => (String(s || '').replace(/(\d)[,.](?=\d{3})/g, '$1').toLowerCase()
  .match(/\d+|(?<!\p{L})(?:vol(?:ume)?|part|tome|tomo|band|חלק|כרך)\.?\s+[\p{L}'"׳״]+/gu) || []).join();
const subtitle = (s) => plain(String(s || '').split(':').slice(1).join(' ')).split(' ').filter((w) => w.length > 2);
// Two books of one set or series: another volume, or "Talmud: Berachot" and "Talmud: Shabbat".
export const differ = (a, b) => {
  const [x, y] = [subtitle(a.title), subtitle(b.title)];
  return volume(a.title) !== volume(b.title) || (x.length > 0 && y.length > 0 && !x.some((w) => y.includes(w)));
};
const isbnOf = (b) => b.match?.isbn13 || b.match?.isbn10 || '';
// The same book twice, as when two photos overlap: the same words, give or take a misread letter,
// or the same record, unless they are two volumes of a set.
export const twin = (a, b) => (plain(a.title) === plain(b.title) && (!a.author || !b.author || plain(a.author) === plain(b.author)))
  || (!differ(a, b) && (same(a, b) || (!!isbnOf(a) && isbnOf(a) === isbnOf(b))));
// Is it on their shelf already? b: { title, author, match }.
export const owns = (b, existing) => [b, b.match].filter(Boolean).some((x) => {
  const others = existing.filter((e) => !differ(e, x));
  return !!findOnShelf(x, others) || others.some((e) => same(e, x));
});

export const waitingShelf = (state, at) => (state.shelf?.books?.length && at - state.shelf.at < WAITS ? state.shelf : null);

const line = (b, n) => `${n}. ${short(b.match?.title || b.title)}${b.match?.author || b.author ? `, ${cleanAuthor(b.match?.author || b.author)}` : ''}${b.sure ? '' : ' (?)'}`;

// As few messages as the list fits in, with the question at the end.
export function split(intro, lines, outro) {
  const messages = [];
  let text = intro;
  let sep = '\n\n';
  for (const l of lines) {
    if (text.length + l.length + 2 > LONGEST) { messages.push(text); text = l; } else text += sep + l;
    sep = '\n';
  }
  if (text.length + outro.length + 2 > LONGEST) { messages.push(text); text = outro; } else text += `\n\n${outro}`;
  return [...messages, text];
}

const question = (lang, count) => (count === 1 ? say(lang, 'Reply "yes" to add it, "no" to skip it, or tell me the right title (like "1 is Dune").')
  : say(lang, 'Say "yes" and I\'ll add them all. If you see mistakes, you can still say yes and fix them afterwards: just tell me, in a text or a voice message, like "5 is Dune" or "3 no".'));

async function lookup(guesses, user, deps) {
  if (!guesses.length) return [];
  const found = await deps.lookup(guesses.map((g) => ({ title: g.title, author: g.author })), user);
  return Promise.all(guesses.map(async (g, i) => {
    let hit = pickMatch(g, found[i]);
    // "Love" on a dark spine is David Loye, when the title is the same.
    const surname = plain(g.author).split(' ').at(-1);
    const theirs = hit?.doubtful && surname && plain(cleanAuthor(hit.author)).split(' ').find((w) => nearly(w, surname));
    if (theirs) hit = pickMatch({ ...g, author: theirs }, found[i]);
    // Perhaps another book: better what the spine says than a wrong one.
    if (!hit || hit.doubtful) return null;
    const { doubtful, found: _f, ...match } = hit;
    const cover_image = match.cover_image || await findCover(user, match, async () => [tidy(found[i])]);
    // The catalogue often has one record for a whole set: keep which volume it is.
    const title = volume(g.title) && volume(g.title) !== volume(match.title) ? g.title : match.title;
    return { ...match, title, cover_image: cover_image || undefined };
  }));
}

// seen: what readSpines found, one per photo.
export async function handleShelfPhoto(user, seen, deps, state) {
  const { lang } = user;
  const guesses = seen.flatMap((s) => s.books);
  const unread = seen.reduce((n, s) => n + s.unreadable_count, 0);
  const more = seen.some((s) => s.more);
  const at = now(deps);
  const next = { ...state, pending: [], recent_dupes: [], last_added: null, unread_photo: null };
  if (!guesses.length) {
    return { kind: 'shelf_photo', shelf: { read: 0, unread, owned: 0 }, state: next,
      replies: [say(lang, "I can see your shelf, but I can't read the spines. Come closer, so one shelf fills the photo, and send it in HD.")] };
  }

  const [matches, existing] = await Promise.all([lookup(guesses, user, deps), deps.existingBooks ? deps.existingBooks(user) : []]);
  const before = waitingShelf(state, at)?.books || [];
  const books = [];
  let owned = 0;
  let twice = 0;
  guesses.forEach((g, i) => {
    const b = { title: g.title, author: g.author, sure: g.confidence === 'high', match: matches[i] };
    if ([...before, ...books].some((x) => twin(x, b))) twice += 1;
    else if (owns(b, existing)) owned += 1;
    else books.push(b);
  });
  const left = Math.max(0, before.length + books.length - MOST);
  if (left) books.splice(books.length - left);
  const all = [...before, ...books];
  const shelf = { read: books.length, sure: books.filter((b) => b.sure).length, unread, owned, twice };

  const notes = [
    books.some((b) => !b.sure) && say(lang, "(?) means I'm not sure."),
    twice > 0 && books.length > 0 && sayN(lang, twice, '{count} book showed up twice, so I listed it once.', '{count} books showed up twice, so I listed them once.'),
    owned && say(lang, 'Skipped {count} already on your shelf.', { count: owned }),
    unread && sayN(lang, unread, "I couldn't read {count} more book. Send me a closer photo of it.", "I couldn't read {count} more books. Send me a closer photo of them."),
    (more || left > 0) && say(lang, "I didn't get to all of them. Send me the rest one shelf at a time."),
  ].filter(Boolean);
  const unread_photo = unread ? { count: unread, which: sayN(lang, unread, '{count} book', '{count} books'), lang, at } : null;
  if (!books.length) {
    if (!owned && before.length) notes.unshift(say(lang, 'Those are all on the list already.'));
    return { kind: 'shelf_photo', shelf, state: { ...next, unread_photo, shelf: before.length ? { at, last: true, books: before } : null },
      replies: [[notes.join('\n'), before.length && question(lang, before.length)].filter(Boolean).join('\n\n')] };
  }
  const intro = sayN(lang, books.length, '📚 I found {count} book on your shelf:', '📚 I found {count} books on your shelf:');
  const outro = [notes.join('\n'), [before.length && say(lang, 'With your other photos, that makes {count}.', { count: all.length }), question(lang, all.length)].filter(Boolean).join(' ')].filter(Boolean).join('\n\n');
  return { kind: 'shelf_photo', shelf, state: { ...next, unread_photo, shelf: { at, last: true, books: all } },
    replies: split(intro, books.map((b, i) => line(b, before.length + i + 1)), outro) };
}

const RANGE = /(\d{1,2})\s*(?:-|–|to|through|עד)\s*(\d{1,2})(?!\d)/gi;
const EXCEPT = /^(?:(?:yes|ok|add|כן|תוסיפו?|הוסיפו?)[\s,]+)?(?:(?:them )?all|everything|all of them|הכל|הכול|את הכל|כולם|את כולם)[\s,]+(?:but|except(?: for)?|apart from|without|not|חוץ מ-?|מלבד|בלי|לא)\s*(?:the |numbers? |את |מספר )*([\d\s,&]*(?:(?:and|ו-?)\s*[\d\s,&]+)*)$/i;
const ONLY = /^(?:add |yes,? |כן,? )?(?:only|just|רק)\s*(?:add |the |numbers? |את )*([\d\s,&]*(?:(?:and|ו-?)\s*[\d\s,&]+)*)$/i;
const LEAVE = /^(?:leave out|without|exclude|take out|delete|תשאירו? בחוץ|תוציאו?|להוציא|תורידו?)\s*(?:the |numbers? |את |מספר )*([\d\s,&]*(?:(?:and|ו-?)\s*[\d\s,&]+)*)$/i;
const BARE = /^(?:#?\d{1,2}(?:\s*(?:,|&|and|ו-?|\s)\s*)?)+$/i;
const FIX = /^(?:(?:the )?(?:number|book|no\.?)\s+|(?:ה?ספר |מספר ))?#?\d{1,2}\s*(?:[:.)=-]|->|(?:is|should be|es|est|ist|é|זה|הוא|היא|צריך להיות|هو|है)(?=\s)|是)/i;
// "5 is by Loye, not Love" and "5 is wrong" don't give a title: the model reads those.
const NO_TITLE = /(?<!\p{L})(?:by|not|isn['’]?t|author|wrong|incorrect|right|correct|מאת|לא|טעות|נכון|הסופרת?|המחברת?)(?!\p{L})|^(?:von|de|par|por|da|do|di|من|作者)(?=\s|$)/iu;
const digits = (s, count) => [...new Set((s.match(/\d+/g) || []).map(Number))].filter((n) => n >= 1 && n <= count);

// Their answer to the list: { out: [3, 7] } adds the others, { only: [1, 4] }, { none }, and
// { fixes: [{ n, title, author }] }, which adds the others too. Null when it isn't one, or needs the model to be read.
export function readShelf(text, count) {
  const said = String(text || '').trim().replace(/[.!]+$/, '')
    .replace(RANGE, (m, a, b) => (Number(a) < Number(b) && Number(b) <= count ? Array.from({ length: b - a + 1 }, (_, i) => Number(a) + i).join(', ') : m));
  if (!said) return null;
  let m;
  if ((m = said.match(EXCEPT) || said.match(LEAVE)) || BARE.test(said)) {
    const out = digits(m ? m[1] : said, count); // he asked which to leave out, so a plain "3, 7" is that
    return out.length ? { out } : null;
  }
  if ((m = said.match(ONLY))) { const only = digits(m[1], count); return only.length ? { only } : null; }
  const { actions, understood } = parseConfirmation(said, count);
  if (!understood) return null;
  const of = (kind) => actions.filter((a) => a.kind === kind).map((a) => a.n);
  const fixes = actions.filter((a) => a.kind === 'correct').map((a) => ({ n: a.n, title: a.text, author: '' }));
  // "12 rules for life" is a title, not number 12.
  if (fixes.length && !said.split(/[,;\n،，；、]+/).every((s) => !/^\s*#?\d+\s+\D/.test(s) || FIX.test(s.trim()) || / है$/.test(s.trim()) || parseConfirmation(s, count).actions.every((a) => a.kind !== 'correct'))) return null;
  if (fixes.some((f) => NO_TITLE.test(f.title))) return null;
  const [out, only] = [of('reject'), of('accept')];
  const kinds = new Set(actions.map((a) => a.kind));
  if (kinds.has('reject_rest')) return fixes.length ? { out, fixes } : only.length ? { only } : { none: true };
  if (kinds.has('accept_rest') || out.length) return { out, ...(fixes.length && { fixes }) };
  if (only.length) return { only, ...(fixes.length && { fixes }) };
  return { out, fixes };
}

const YES = /^(?:y|yes|yep|yeah|yes please|כן)[.! ]*$/i;
const CLEAR = /(?<!\p{L})(?:add (?:them|all|the)|all|leave out|except|תוסיפו?|הוסיפו?|הכל|הכול|כולם)(?!\p{L})/iu;
// What else he may be waiting for an answer to. A yes is then about that.
const OTHERS = ['hand', 'know', 'task', 'offer', 'reading', 'area_ask', 'lend_ask', 'isbn_ask', 'forget', 'feedback', 'naming_group', 'starting_group', 'awaiting_title', 'browse', 'deposit_pick'];

// books: [{ n, title, author }]. added: they are on the shelf by now.
async function ask(said, books, added, deps) {
  const r = await deps.readShelf?.(said, books, added).catch((e) => { console.error('agent shelf answer', e.message); return null; });
  if (!r || r.answer === 'other') return null;
  if (r.answer === 'which') return { unclear: true };
  const listed = (n) => books.some((b) => b.n === n);
  const text = (s) => (s || '').trim().slice(0, 200);
  return {
    answer: r.answer,
    numbered: [...new Set(r.numbers || [])].filter(listed),
    fixes: (r.fixes || []).filter((f) => listed(f.n) && text(f.title)).map((f) => ({ n: f.n, title: text(f.title), author: text(f.author) })),
  };
}

// The same once the books are on their shelf: { fixes, out }, or null. A plain number or a yes is
// about something else by then, and so is "3 no" after another subject.
export async function shelfAfter(said, state, deps, elsewhere, voice = false) {
  const added = state.last_added;
  const at = now(deps);
  if (!added?.shelf || !said || waitingShelf(state, at) || at - added.at > 24 * HOUR || !deps.fixBook || state.pending?.length || OTHERS.some((k) => state[k] && !(k === 'offer' && state.offer.suggested))) return null; // the book he suggested came with these (suggest.js)
  const { books } = added;
  const has = (n) => books.some((b) => b.n === n);
  const known = byRules(said, Math.max(...books.map((b) => b.n)), voice);
  if (known) {
    const fixes = (known.fixes || []).filter((f) => has(f.n));
    const out = added.later || BARE.test(said.trim()) ? [] : (known.out || []).filter(has);
    return fixes.length || out.length ? { fixes, out } : null;
  }
  // Right after the yes any sentence can be a correction ("the one by Love is by Loye"), later only one with a number.
  if (elsewhere || reaction(said) || readTakeBack(said) || (added.later && !FIX.test(said.trim()))) return null;
  const r = await ask(said, books, true, deps);
  if (r?.unclear) return r;
  if (!r || !['add', 'fix'].includes(r.answer)) return null;
  return r.fixes.length || r.numbered.length ? { fixes: r.fixes, out: r.numbered } : null;
}

// The set phrases. A correction in a voice note goes to the model: it's a sentence, with full stops
// where a text has commas.
function byRules(said, count, voice) {
  const answer = readShelf(said, count);
  return voice && answer?.fixes?.length ? null : answer;
}

// Null when none of those books is still theirs. Taking a book off the shelf asks first, as always.
export async function changeAdded(user, { fixes, out, unclear }, deps, state) {
  const { lang } = user;
  if (unclear) return askWhich(lang, state);
  const { books } = state.last_added;
  const mine = new Set((await deps.existingBooks(user)).map((b) => b.id));
  const listed = (n) => books.find((b) => b.n === n && mine.has(b.id));
  const wrong = fixes.filter((f) => !out.includes(f.n) && listed(f.n));
  const gone = out.map(listed).filter(Boolean);
  if (!wrong.length && !gone.length) return null;
  const matches = await lookup(wrong.map((f) => ({ ...f, language: '' })), user, deps);
  const right = wrong.map((f, i) => ({ title: f.title, author: f.author, sure: true, match: matches[i] }));
  await Promise.all(right.map((b, i) => deps.fixBook(listed(wrong[i].n).id, b.match || { title: b.title, author: b.author, needs_isbn: true })));
  const after = books.map((b) => {
    const i = wrong.findIndex((f) => f.n === b.n);
    return i < 0 ? b : { ...b, title: right[i].match?.title || right[i].title, author: right[i].match?.author || right[i].author };
  });
  const next = { ...state, last_added: { ...state.last_added, books: after } };
  const text = wrong.length ? fixedLine(lang, wrong.map((f, i) => line(right[i], f.n))) : '';
  const shelf = { fixed: wrong.length };
  if (!gone.length) return { kind: 'shelf_answer', shelf, state: next, replies: [text] };
  const r = await takeBack(user, { all: true }, deps, next, gone);
  return { kind: 'shelf_answer', shelf, state: r.state, replies: text ? [text, ...r.replies] : r.replies };
}

// "There are mistakes", without saying which.
const askWhich = (lang, state) => ({ kind: 'shelf_answer', shelf: { fixed: 0 }, state,
  replies: [say(lang, 'Which ones? Tell me the number and the right title, in a text or a voice message, like "5 is Dune".')] });
const fixedLine = (lang, lines) => say(lang, 'Fixed: {titles}.', { titles: lines.join('; ') });

// -> their answer to the list, or null when the message is about something else. elsewhere: it's a
// command, a greeting or another set phrase.
export async function shelfAnswer(said, state, deps, elsewhere, voice = false) {
  const at = now(deps);
  const shelf = waitingShelf(state, at);
  if (!shelf || !said || state.pending?.length || OTHERS.some((k) => state[k])) return null;
  const answer = byRules(said, shelf.books.length, voice);
  if (answer) {
    // Later on, "ok" can be about anything.
    const meant = shelf.last || CLEAR.test(said) || (at - shelf.at < 2 * HOUR && YES.test(toEnglish(said)?.text || said));
    return meant ? answer : null;
  }
  if ((!shelf.last && !FIX.test(said.trim())) || elsewhere) return null;
  const r = await ask(said, shelf.books.map((b, i) => ({ n: i + 1, title: b.match?.title || b.title, author: b.match?.author || b.author })), false, deps);
  if (!r) return null;
  if (r.unclear) return r;
  const { numbered, fixes } = r;
  if (r.answer === 'none') return { none: true };
  if (r.answer === 'only') return numbered.length ? { only: numbered, fixes } : null;
  if (r.answer === 'add') return { out: numbered, fixes };
  return fixes.length ? { fixes, ask: true } : null; // they asked him to wait with the rest
}

export async function answerShelf(user, { out = [], only = null, none = false, fixes = [], ask = false, unclear = false }, deps, state) {
  const { lang } = user;
  if (unclear) return askWhich(lang, state);
  const at = now(deps);
  const books = [...waitingShelf(state, at).books];
  const fixed = fixes.filter((f) => !out.includes(f.n));
  const matches = await lookup(fixed.map((f) => ({ ...f, language: '' })), user, deps);
  fixed.forEach((f, i) => { books[f.n - 1] = { title: f.title, author: f.author, sure: true, match: matches[i] }; });

  if (ask) {
    return { kind: 'shelf_answer', shelf: { fixed: fixed.length }, state: { ...state, shelf: { at, last: true, books } },
      replies: split(say(lang, 'Got it, I changed that:'), fixed.map((f) => line(books[f.n - 1], f.n)), question(lang, books.length)) };
  }
  if (none) {
    return { kind: 'shelf_answer', shelf: { added: 0, left_out: books.length }, state: { ...state, shelf: null }, replies: [say(lang, "OK, I haven't added any of them.")] };
  }

  const wanted = (_, i) => (only ? only.includes(i + 1) : !out.includes(i + 1));
  const keep = books.filter(wanted);
  const left = books.filter((b, i) => !wanted(b, i));
  // One they have added in the meantime, or before a try that stopped halfway.
  const existing = deps.existingBooks ? await deps.existingBooks(user) : [];
  const toAdd = keep.filter((b) => !owns(b, existing));
  const { added, failed } = toAdd.length
    ? await deps.addBooks(user, toAdd.map((b, list) => ({ ...(b.match || { title: b.title, author: b.author, needs_isbn: true }), added_via: 'agent_shelf', list })))
    : { added: [], failed: [] };

  const parts = [];
  const names = (list, most = 8) => {
    const shown = list.slice(0, most).map((b) => short(b.match?.title || b.title)).join(', ');
    return list.length > most ? say(lang, '{titles} and {count} more', { titles: shown, count: list.length - most }) : shown;
  };
  if (added.length) parts.push(`${warm(lang, sayN(lang, added.length, '✓ Added {count} book: {titles}.', '✓ Added {count} books: {titles}.', { titles: names(added) }), added.length > 1 ? 'added_many' : 'added', added[0].title)} ${shelfCount(lang, existing.length + added.length)}`);
  const corrected = fixed.filter((f) => toAdd.includes(books[f.n - 1]) && !failed.some((x) => toAdd[x.list] === books[f.n - 1]));
  if (corrected.length) parts.push(fixedLine(lang, corrected.map((f) => line(books[f.n - 1], f.n))));
  if (keep.length > toAdd.length) parts.push(say(lang, 'Skipped {count} already on your shelf.', { count: keep.length - toAdd.length }));
  if (left.length) parts.push(say(lang, 'Left out: {titles}.', { titles: names(left) }));
  const again = failed.map((f) => toAdd[f.list]);
  if (again.length) parts.push(`${say(lang, again.length === 1 ? "I couldn't save {titles}. I'll keep it on the list." : "I couldn't save {titles}. I'll keep them on the list.", { titles: names(again) })} ${question(lang, again.length)}`);
  else if (added.length > 1 && !corrected.length) parts.push(say(lang, 'If you see any mistakes, tell me in a text or a voice message, like "5 is Dune" or "3 no", and I\'ll fix them.'));
  const saved = justAdded(added, deps);
  // In the order of the list, with their numbers there.
  const last_added = saved && { ...saved, shelf: true, books: added.filter((b) => b.id)
    .map((b) => ({ id: b.id, title: b.title, author: b.author || '', n: books.indexOf(toAdd[b.list]) + 1 })).sort((a, b) => a.n - b.n) };
  return {
    kind: 'shelf_answer',
    shelf: { added: added.length, left_out: left.length, fixed: fixed.length },
    state: { ...state, recent_dupes: [], last_added, shelf: again.length ? { at, last: true, books: again } : null },
    replies: [parts.join('\n')],
  };
}
