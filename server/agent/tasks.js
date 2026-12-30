// Things people ask Dewey to do with their books and loans, in their own words:
//
//   "I gave Dana the book"            lend         mark it as lent (from her request, or directly)
//   "she returned it"                 got_back     my book is back
//   "I gave Dune back to Sam"         gave_back    a book I borrowed is back
//   "Dana can keep it till March 3"   give_time    a later due date for my borrower
//   "can I keep it another week?"     ask_time     ask the owner for a later due date
//   "remind Dana it's due"            remind       nudge my borrower
//   "tell Dana yes" / "no"            approve / decline   answer a borrow request, or a request for more time
//   "cancel my request for Dune"      cancel_request   take back a request I sent, before I have the book
//   "remove Sapiens"                  remove       take a book off my shelf (just added by mistake: takeBack.js)
//   "don't lend this one"             hide         keep it to myself; show: lend it again
//
// The model (interpret.js) works out what they want, and any title, name and date. This
// file finds the book, asks which one when it isn't clear, and always asks for a yes
// before changing anything or messaging anyone. What's being asked is kept in
// state.task, and any other message drops it, so a later "yes" can't set it off.
//
// deps (taskDeps.js):
//   myBooks(user), borrowedBooks(user)   as in about.js, with id, borrower / owner
//   openRequests(user)  -> [{ id, book_id, title, name, status, due }] pending or approved, for my books
//   sentRequests(user)  -> the same, for books I asked for and don't have yet; name is the lender
//   openExtensions(user) -> [{ id, book_id, title, name, due }] people waiting for more time; due is the date they asked for
//   contacts(user)      -> [{ id, name, friend, joined, address }] friends and members of my groups;
//                          only a friend has an address, and may have no name
//   waitingFor(user, ids) -> [{ id, book_id, title, name }] who still waits for these books of mine
//   doTask(user, kind, { book, to, date }) -> { ok } or { sent: false } etc.; throws when it can't

import { emailKit } from '../shared/emailLanguage.js';
import { titlesAgree } from './conversation.js';
import { say } from './lang.js';
import { fullNumber } from '../shared/loanLinks.js';
import { warm } from './cheer.js';
import { askHow, saysAll } from './handover.js';
import { firstAsk } from './know.js';
import { askItem } from './account.js';
import { rateQuestion } from './rate.js';
import { SHARING, answerSharing } from './shareShelf.js';
import { pickThese, readWhich } from './takeBack.js';

export const TASKS = ['lend', 'got_back', 'gave_back', 'give_time', 'ask_time', 'remind', 'approve', 'decline', 'cancel_request', 'remove', 'hide', 'show'];

const PAGE = 9;
const LOAN_DAYS = 30; // as on the website (CheckoutModal, ExtensionRequestModal)
const MORE_DAYS = 14;

export const YES = /^(?:y|yes|yep|yeah|yup|sure|ok|okay|please|correct|right|do it|go ahead|send it|yes,? (?:please|do it|go ahead|thanks|send it)|👍|כן|כן,? (?:בבקשה|תודה)|בטח|אוקיי|אוקי|סבבה|יאללה|נכון|בבקשה)[\s.!👍🙏]*$/i;
export const NO = /^(?:n|no|nope|nah|none|cancel|stop|undo|never ?mind|forget it|don'?t|no,? (?:thanks|thank you|don'?t|cancel)|לא|לא,? תודה|ביטול|בטל|עזוב|עזבו|לא משנה)[\s.!]*$/i;
const PLAIN_NO = /^(?:n|no|nope|nah|no,? (?:thanks|thank you)|לא|לא,? תודה)[\s.!]*$/i;
const EMAIL = /[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}/i;

const short = (t) => String(t).split(':')[0].trim();
const low = (s) => String(s || '').trim().toLowerCase();

// "Dana" is "Dana Levi", and "dana l" is too; "Dan" isn't.
export function sameName(said, name) {
  const [a, b] = [low(said), low(name)];
  if (!a || !b) return false;
  if (a === b) return true;
  const [x, y] = [a.split(/\s+/), b.split(/\s+/)];
  return x[0] === y[0] && (x.length === 1 || y.length === 1 || y[1].startsWith(x[1]) || x[1].startsWith(y[1]));
}

// How many letters differ, counting two swapped ones as one.
function letters(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
export const nearly = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && letters(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1));

// Who they may mean when no name fits: a friend's address ("myron" is myron@…), last name, or a
// misspelled name. Always asked first ("Did you mean Myron?"), and only ever a friend of theirs.
export function guessPeople(said, people) {
  const words = low(said).split(/\s+/).filter(Boolean);
  const all = words.join('');
  if (all.length < 3) return [];
  const friends = people.filter((p) => p.friend);
  const byAddress = friends.filter((p) => {
    const local = low(p.address).split('@')[0].split('+')[0];
    const parts = local.split(/[._\-\d]+/).filter(Boolean);
    return words.every((w) => w.length > 1 && parts.some((x) => nearly(w, x))) || local.replace(/[._\-\d]/g, '').startsWith(all);
  });
  const named = friends.filter((p) => { const n = low(p.name).split(/\s+/).filter(Boolean); return n.length && words.every((w) => n.some((x) => nearly(w, x))); });
  return [...new Set([...byAddress, ...named])];
}
// What a friend is called in a list, and once chosen: "Myron (myron@example.com)" when they have
// no name, by what the person called them.
const label = (p) => p.name || p.address || p.email || p.phone;
// "Dana 054-123-4567": someone who isn't on the list, by phone number (shared/loanLinks.ts).
const NUMBER = /\+?\(?\d[\d\s().-]{5,}\d/;
const byNumber = (text, own, person = '') => {
  const typed = String(text || '').match(NUMBER)?.[0];
  const phone = typed && fullNumber(typed, own);
  return phone ? { name: text.replace(typed, '').replace(/[<>(),;:]/g, ' ').replace(/\s+/g, ' ').trim() || (NUMBER.test(person) ? '' : person), phone } : null;
};
const called = (p, said) => (p.name || !p.address || !said || low(said).includes('@') ? p : { ...p, name: said.trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()), label: `${said.trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase())} (${p.address})` });

const sameTitle = (a, b) => low(a) === low(b) || low(short(a)) === low(short(b));
export const byTitle = (title, books) => {
  const exact = books.filter((b) => sameTitle(title, b.title));
  return exact.length ? exact : books.filter((b) => titlesAgree(title, b.title));
};

const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date, n) => day(new Date(`${date}T00:00:00Z`).getTime() + n * 86400000);

// The date they said, or one worked out from "another week", never in the past.
function dateFor(kind, { until, days }, book, today) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(until || '') && !Number.isNaN(Date.parse(until)) && until > today && until < addDays(today, 730)) return until;
  const n = days > 0 && days <= 730 ? Math.round(days) : 0;
  if (kind === 'lend') return n ? addDays(today, n) : book.due > today ? book.due : addDays(today, LOAN_DAYS);
  const from = book.due > today ? String(book.due).slice(0, 10) : today;
  return addDays(from, n || MORE_DAYS);
}

const DATED = new Set(['lend', 'give_time', 'ask_time']);
const SWAP = { got_back: 'gave_back', gave_back: 'got_back', give_time: 'ask_time', ask_time: 'give_time', cancel_request: 'decline' };

async function pool(kind, user, deps) {
  if (kind === 'gave_back' || kind === 'ask_time') return deps.borrowedBooks(user);
  if (kind === 'approve' || kind === 'decline') {
    const [requests, more] = await Promise.all([deps.openRequests(user), moreTime(user, deps)]);
    return [...requests.filter((r) => r.status === 'pending').map(asRequest), ...more];
  }
  if (kind === 'cancel_request') return ((await deps.sentRequests?.(user)) || []).map(asRequest);
  const mine = await deps.myBooks(user);
  if (['got_back', 'give_time', 'remind'].includes(kind)) return mine.filter((b) => b.status === 'checked_out');
  if (kind === 'hide') return mine.filter((b) => b.status !== 'personal' && !b.theirs);
  if (kind === 'show') return mine.filter((b) => b.status === 'personal' && !b.taken);
  return mine;
}
const asRequest = (r) => ({ id: r.book_id, request_id: r.id, title: r.title, who: r.name, due: r.due || '', requested: r.status });

const moreTime = async (user, deps) => ((await deps.openExtensions?.(user)) || []).map((r) => ({ id: r.book_id, extension_id: r.id, title: r.title, who: r.name, due: r.due }));

// What they said narrows the list; a name it can't place is left for them to see and correct.
function narrow(books, { title, person }) {
  const titled = title ? byTitle(title, books) : books;
  const named = person ? titled.filter((b) => sameName(person, b.who)) : [];
  return named.length ? named : titled;
}

const out = (state, task, ...replies) => ({ kind: 'task', state: { ...state, offer: null, browse: null, naming_group: false, task }, replies });
const lines = (...l) => l.filter(Boolean).join('\n');
const numbered = (rows) => rows.map((r, i) => `${i + 1}. ${r}`).join('\n');

function nothing(kind, title, lang) {
  if (kind === 'approve' || kind === 'decline') return say(lang, 'No borrow requests are waiting for your answer right now.');
  if (kind === 'cancel_request') return title ? say(lang, "I don't see an open request from you for {title}.", { title }) : say(lang, "You have no open requests. Tell me a title, and I'll see who has it.");
  if (kind === 'gave_back' || kind === 'ask_time') return title ? say(lang, "I don't see {title} among the books you're borrowing.", { title }) : say(lang, "You're not borrowing any books right now.");
  if (['got_back', 'give_time', 'remind'].includes(kind)) return title ? say(lang, "I don't see {title} among the books you've lent out.", { title }) : say(lang, 'None of your books are lent out right now.');
  return title ? say(lang, "I don't see {title} on your shelf.", { title }) : say(lang, 'Which book? Tell me its title.');
}

export async function startTask(user, asked, deps, state) {
  const { lang } = user;
  let { kind } = asked;
  const today = deps.today?.() || day(Date.now());
  let books = narrow(await pool(kind, user, deps), asked);
  // They said yes already, and changed their mind before the book was handed over.
  if (kind === 'decline' && !books.length && (asked.title || asked.person)) books = narrow((await deps.openRequests(user)).filter((r) => r.status === 'approved').map(asRequest), asked);
  if (kind === 'remove' && asked.recent?.length) {
    // "Not the second one": the books that were just added, in the order he listed them.
    const recent = asked.recent.map((b) => books.find((x) => x.id === b.id)).filter(Boolean);
    if (!asked.title) {
      if (asked.said?.which) return takeBack(user, asked.said, deps, state, asked.recent);
      if (recent.length && asked.said !== false) return takeBack(user, asked.said || { one: true }, deps, state, recent);
      books = [];
    } else if (recent.length) books = recent; // not another copy of the same book
  }

  // "Dana can keep it longer", when she asked for a date and they don't name another.
  if (kind === 'give_time' && !asked.until && !asked.days) {
    const waiting = narrow(await moreTime(user, deps), asked).filter((r) => books.some((b) => b.id === r.id));
    if (waiting.length) { kind = 'approve'; books = waiting; }
  }

  // "I returned it" and "it's back" are easy to mix up, so look on the other side too.
  if (!books.length && SWAP[kind]) {
    const other = narrow(await pool(SWAP[kind], user, deps), asked);
    if (other.length) { kind = SWAP[kind]; books = other; }
  }

  if (kind === 'lend') {
    const requests = (await deps.openRequests(user)).map(asRequest).filter((r) =>
      (!asked.person || sameName(asked.person, r.who)) && (!asked.title || byTitle(asked.title, [r]).length));
    if (requests.length && (asked.person || asked.title || requests.length === 1)) books = requests;
    else if (!asked.title) return out(state, { step: 'title', asked: { ...asked, kind } }, say(lang, 'Which book? Tell me its title.'));
    else {
      const lent = books.find((b) => b.status === 'checked_out');
      books = books.filter((b) => b.status !== 'checked_out');
      if (!books.length && lent) return out(state, null, say(lang, '{title} is already marked as lent to {name}.', { title: short(lent.title), name: say(lang, lent.who) }));
    }
  }

  if (!books.length) {
    const ask = !asked.title && ['remove', 'hide', 'show'].includes(kind);
    return out(state, ask ? { step: 'title', asked: { ...asked, kind } } : null, nothing(kind, asked.title, lang));
  }
  // Two copies of one book on their own shelf: either will do.
  const alike = ['lend', 'remove', 'hide', 'show'].includes(kind) && !books.some((b) => b.request_id) && books.every((b) => sameTitle(b.title, books[0].title));
  if (alike && books.length > 1) {
    // The one nobody is waiting for.
    const asked = (await deps.openRequests(user)).map((r) => r.book_id);
    books = [books.find((b) => b.status !== 'checked_out' && !asked.includes(b.id)) || books.find((b) => b.status !== 'checked_out') || books[0]];
  }
  if (books.length > PAGE) return out(state, { step: 'title', asked: { ...asked, kind } }, say(lang, 'Which book? Tell me its title.'));
  if (books.length > 1 && kind === 'remove') return whichToRemove(lang, { kind }, books, state);
  if (books.length > 1) {
    const rows = books.map((b) => (b.who && (b.request_id || b.status !== 'available') ? `${short(b.title)} (${say(lang, b.who)})` : short(b.title)));
    return out(state, { step: 'pick', asked: { ...asked, kind }, books }, lines(say(lang, 'Which one?'), numbered(rows), say(lang, 'Reply with a number.')));
  }
  return withBook(user, { ...asked, kind }, books[0], deps, state, today);
}

// "No, delete": the books that were added a moment ago, by their id, because they may have
// another copy of the same one. `added` is in the order he named them.
export async function takeBack(user, said, deps, state, added) {
  const { lang } = user;
  const mine = new Map((await deps.myBooks(user)).map((b) => [b.id, b]));
  const here = (list) => list.map((b) => mine.get(b.id)).filter(Boolean);
  const these = pickThese(said, added);
  if (these && here(these).length) return askRemove(user, here(these), deps, state);
  const books = here(added).slice(0, PAGE);
  if (!books.length) return out(state, { step: 'title', asked: { kind: 'remove' } }, say(lang, 'Which book? Tell me its title.'));
  if (books.length === 1) return askRemove(user, books, deps, state);
  return whichToRemove(lang, { kind: 'remove' }, books, state);
}

const whichToRemove = (lang, asked, books, state) => out(state, { step: 'pick', asked, books }, lines(
  say(lang, 'Which one?'), numbered(books.map((b) => short(b.title))), say(lang, 'Reply with a number, or "all".'),
));

// One question for all of them. Whoever still waits for one of them hears that they can't have it.
async function askRemove(user, books, deps, state) {
  const { lang } = user;
  const lent = books.filter((b) => b.status === 'checked_out').map((b) => say(lang, "{title} is lent out right now. Tell me when it's back, and then I can do that.", { title: short(b.title) }));
  const free = books.filter((b) => b.status !== 'checked_out');
  if (!free.length) return out(state, null, lines(...lent));
  const waiting = deps.waitingFor ? await deps.waitingFor(user, free.map((b) => b.id)) : [];
  const title = free.map((b) => short(b.title)).join(', ');
  const task = {
    step: 'confirm', asked: { kind: 'remove' }, book: free[0], date: '', vars: { title },
    books: free.map((b) => ({ id: b.id, title: b.title, requests: waiting.filter((r) => r.book_id === b.id).map((r) => r.id) })),
  };
  return out(state, task, lines(
    say(lang, "Remove {title} from your shelf? This can't be undone.", { title }),
    ...waiting.map((r) => say(lang, "{name} asked to borrow {title}. If you remove it, I'll let them know they can't.", { name: say(lang, r.name), title: short(free.find((b) => b.id === r.book_id).title) })),
    ...lent,
    say(lang, 'Reply yes or no.'),
  ));
}

async function removeAll(user, task, deps, state) {
  const { lang } = user;
  const gone = [];
  let error = null;
  const asked = task.books || [task.book];
  for (const book of asked) {
    try { await deps.doTask(user, 'remove', { book }); gone.push(book); } catch (e) { console.error('agent task remove', e.message); error = e; }
  }
  if (!gone.length) throw error;
  const titles = (list) => list.map((b) => short(b.title)).join(', ');
  const left = asked.filter((b) => !gone.includes(b));
  return out(state, null, lines(
    say(lang, gone.length === 1 ? '✓ {title} is off your shelf.' : '✓ {title} are off your shelf.', { title: titles(gone) }),
    left.length ? say(lang, "I couldn't remove {title}.", { title: titles(left) }) : '',
  ));
}

async function withBook(user, asked, book, deps, state, today = deps.today?.() || day(Date.now())) {
  const { lang } = user;
  if (asked.kind === 'answer') return out(state, { step: 'answer', item: book }, askItem(lang, book));
  if (asked.kind === 'remove') return askRemove(user, [book], deps, state);
  if (asked.kind === 'hide' && book.status === 'checked_out') {
    return out(state, null, say(lang, "{title} is lent out right now. Tell me when it's back, and then I can do that.", { title: short(book.title) }));
  }
  if (asked.kind !== 'lend' || book.request_id) return confirm(user, asked, book, null, state, today);

  const dialled = byNumber(asked.person, user.phone_number);
  if (dialled) return confirm(user, asked, book, dialled, state, today);
  const people = await deps.contacts(user);
  const named = asked.person ? people.filter((p) => sameName(asked.person, p.name)) : [];
  if (named.length === 1) return confirm(user, asked, book, named[0], state, today);
  const guesses = asked.person && !named.length ? guessPeople(asked.person, people) : [];
  if (guesses.length === 1) return confirm(user, { ...asked, guessed: true }, book, called(guesses[0], asked.person), state, today);
  // Friends without a name come last, so the list starts with people they'll recognise.
  const options = (named.length ? named : guesses.length ? guesses : [...people.filter((p) => p.name), ...people.filter((p) => !p.name)]).slice(0, PAGE);
  return out(state, { step: 'person', asked, book, people: options, others: people.filter((p) => !options.includes(p)) }, lines(
    asked.person && !named.length && !guesses.length ? say(lang, "I don't see {name} among your friends on Shelf.", { name: asked.person }) : '',
    say(lang, 'Who did you lend {title} to?', { title: short(book.title) }),
    options.length ? numbered(options.map(label)) : '',
    options.length ? say(lang, "Reply with a number from the list. If they aren't on it, send their phone number or email address.") : say(lang, 'Reply with their phone number or email address.'),
  ));
}

function confirm(user, asked, book, to, state, today) {
  const { lang } = user;
  const { kind } = asked;
  const more = !!book.extension_id;
  const iso = more ? String(book.due).slice(0, 10) : DATED.has(kind) ? dateFor(kind, asked, book, today) : '';
  const vars = {
    title: short(book.title),
    name: say(lang, (to ? to.label || label(to) : book.who) || 'A member'),
    date: iso && emailKit(lang).formatDate(iso, { day: 'numeric', month: 'long', timeZone: 'UTC' }),
  };
  const question = {
    lend: () => to?.phone ? say(lang, "Mark {title} as lent to {name}, due back {date}? You'll get a message to send them, so they can confirm it.", vars) : `${asked.guessed ? `${say(lang, 'Did you mean {name}?', vars)}\n` : ''}${to?.friend && !to.joined
      ? say(lang, "Mark {title} as lent to {name}, due back {date}? They're not on Shelf yet, so they'll get an email with an invitation.", vars)
      : say(lang, "Mark {title} as lent to {name}, due back {date}? I'll let them know.", vars)}`,
    got_back: () => say(lang, 'Mark {title} as back from {name}?', vars),
    gave_back: () => say(lang, 'Mark {title} as returned to {name}?', vars),
    give_time: () => say(lang, "Give {name} until {date} to return {title}? I'll let them know.", vars),
    ask_time: () => say(lang, 'Ask {name} if you can keep {title} until {date}?', vars),
    remind: () => say(lang, 'Send {name} a reminder about {title}?', vars),
    approve: () => more ? say(lang, "Give {name} until {date} to return {title}? I'll let them know.", vars) : say(lang, 'Tell {name} yes, they can borrow {title}?', vars),
    decline: () => more ? say(lang, 'Tell {name} the due date for {title} stays the same?', vars) : say(lang, "Tell {name} you can't lend {title} right now?", vars),
    cancel_request: () => say(lang, "Cancel your request to borrow {title} from {name}? I'll let them know.", vars),
    hide: () => say(lang, "Keep {title} to yourself? It stays on your shelf, but nobody can see it or ask for it.", vars),
    show: () => say(lang, 'Let people borrow {title} again?', vars),
  }[kind]();
  return out(state, { step: 'confirm', asked, book, to, date: iso, vars }, `${question}\n${say(lang, 'Reply yes or no.')}`);
}

// A reply to what state.task asked, or null when it's about something else.
export function readTask(text, task, written = text, own = '') { // written: their own words, before they became English
  const t = String(text || '').trim();
  if (!task || !t) return null;
  // Something that waits for them (account.js): a plain no is their answer, "never mind" isn't.
  if (task.step === 'answer') return YES.test(t) ? { yes: true } : PLAIN_NO.test(t) ? { decline: true } : NO.test(t) ? { no: true } : null;
  // "No" to "did you mean Myron?" is about the name; "never mind" is about the loan.
  if (task.asked?.guessed && PLAIN_NO.test(t)) return { other: true };
  if (NO.test(t)) return { no: true };
  if (task.step === 'confirm') return YES.test(t) ? { yes: true } : null;
  if (task.step === 'pick' && task.asked.kind === 'remove') {
    const these = pickThese(saysAll(written) ? { all: true } : readWhich(t), task.books);
    if (these) return { items: these };
  }
  const dialled = task.step === 'person' && !EMAIL.test(t) ? byNumber(t, own, task.asked.person) : null;
  if (dialled) return { item: dialled };
  const n = Number(t.match(/^#?(\d+)[.!]*$/)?.[1]);
  const listed = task.step === 'pick' ? task.books : task.step === 'person' ? task.people : [];
  if (n) return listed[n - 1] ? { item: listed[n - 1] } : null;
  if (task.step === 'person') {
    const email = t.match(EMAIL)?.[0];
    if (email) return { item: { name: t.replace(email, '').replace(/[<>(),;:]/g, ' ').replace(/\s+/g, ' ').trim() || task.asked.person || '', email: email.toLowerCase() } };
    const all = [...listed, ...(task.others || [])];
    const hits = [listed, all].map((l) => l.filter((p) => sameName(t, p.name))).find((l) => l.length) || [];
    if (hits.length === 1) return { item: hits[0] };
    // Several, or a guess: asked again with what they said.
    return hits.length || guessPeople(t, all).length ? { person: t } : null;
  }
  if (task.step === 'pick') {
    const titled = byTitle(t, listed);
    const hits = titled.length ? titled : listed.filter((b) => sameName(t, b.who));
    return hits.length === 1 ? { item: hits[0] } : null;
  }
  return t.length <= 120 && !/[?？؟]/.test(t) ? { title: t.replace(/[.!]+$/, '') } : null;
}

export async function answerTask(user, answer, deps, before) {
  const { lang } = user;
  const { task } = before;
  const state = { ...before, task: null };
  if (SHARING.includes(task.asked?.kind)) return answerSharing(user, answer, deps, state, task);
  if (answer.other) return withBook(user, { ...task.asked, guessed: false, person: '' }, task.book, deps, state);
  if (answer.person) return withBook(user, { ...task.asked, person: answer.person }, task.book, deps, state);
  if (answer.no) return out(state, null, say(lang, "OK, I'll leave it as it is."));
  if (answer.title) return startTask(user, { ...task.asked, title: answer.title }, deps, state);
  if (task.step === 'answer') return answerItem(user, task.item, !!answer.yes, deps, state);
  if (answer.items) return askRemove(user, answer.items, deps, state);
  if (task.step === 'pick') return withBook(user, task.asked, answer.item, deps, state);
  if (task.step === 'person') return confirm(user, task.asked, task.book, answer.item, state, deps.today?.() || day(Date.now()));

  const { asked: { kind }, book, to, date, vars } = task;
  let r;
  try {
    // Someone who only came through their invite link: do they know them?
    const first = kind === 'approve' && book.request_id ? await firstAsk(user, book.request_id, deps, state) : null;
    if (first) return first;
    if (kind === 'remove') return await removeAll(user, task, deps, state);
    r = await deps.doTask(user, kind, { book, to, date }) || {};
  } catch (e) {
    console.error('agent task', kind, e.message);
    // 403, 404 and 409: the loan or request changed since we asked.
    return out(state, null, [403, 404, 409].includes(e.status) ? say(lang, 'That has already changed, so I left it alone.') : say(lang, "Sorry, that didn't work. Try again in a minute."));
  }
  const done = {
    lend: () => warm(lang, say(lang, '✓ {title} is marked as lent to {name}, due back {date}.', vars), 'lend'),
    got_back: () => [warm(lang, say(lang, '✓ {title} is back on your shelf.', vars), 'got_back'), r.damage && say(lang, 'If it came back badly damaged, text "damaged" within a week.')].filter(Boolean).join('\n'),
    gave_back: () => warm(lang, r.awaiting ? say(lang, '✓ I told {name}. The loan closes once they confirm they have it.', vars) : say(lang, '✓ {title} is marked as returned to {name}.', vars), 'gave_back'),
    give_time: () => warm(lang, say(lang, '✓ {name} has until {date} now.', vars), 'kind'),
    ask_time: () => say(lang, "✓ I asked {name}. The due date changes only if they say yes, and I'll let you know.", vars),
    remind: () => (r.sent === 'later' ? say(lang, "Shelf doesn't send reminders on Shabbat or Jewish holidays, so {name} gets it afterwards.", vars)
      : r.sent === 'already' ? say(lang, '{name} already got a reminder today.', vars)
      : r.sent === false ? say(lang, "I can't reach {name} right now, so it's best to ask them yourself.", vars)
        : say(lang, '✓ I sent {name} a reminder.', vars)),
    approve: () => book.extension_id ? warm(lang, say(lang, '✓ {name} has until {date} now.', vars), 'kind') : r.lent ? warm(lang, say(lang, '✓ "{title}" is marked as lent to {name}.', vars), 'lend') : askHow(lang, { id: book.request_id, who: vars.name, title: book.title }),
    decline: () => book.extension_id ? say(lang, 'OK, I let {name} know the due date for {title} stays the same.', vars) : say(lang, 'OK, I let {name} know you can\'t lend "{title}" right now.', vars),
    cancel_request: () => say(lang, '✓ I cancelled your request for {title} and let {name} know.', vars),
    hide: () => say(lang, '✓ {title} is only for you now. To lend it again, text me that people can borrow it.', vars),
    show: () => say(lang, '✓ People can borrow {title} again.', vars),
  }[kind]();
  if (r.invite) return out(state, null, `${done}\n\n${say(lang, "Now send them this message. When they press send in it, the book is on their Shelf too and you're friends:")}`, r.invite.message);
  if (r.rate) return out({ ...state, rate: { ...r.rate, at: Date.now(), last: true } }, null, `${done}\n\n${rateQuestion(lang, r.rate)}`);
  return out(state, null, done);
}

// Their yes or no to a borrow request, a friend request and the like. They were asked just now,
// so it isn't asked again.
async function answerItem(user, item, yes, deps, state) {
  if (item.request_id || item.extension_id) {
    const { task } = confirm(user, { kind: yes ? 'approve' : 'decline' }, item, null, state, deps.today?.() || day(Date.now())).state;
    return answerTask(user, { yes: true }, deps, { ...state, task });
  }
  try {
    return out(state, null, await deps.answerWaiting(user, item, yes));
  } catch (e) {
    console.error('agent answer', item.type, e.message);
    return out(state, null, [403, 404, 409].includes(e.status) ? say(user.lang, 'That has already changed, so I left it alone.') : say(user.lang, "Sorry, that didn't work. Try again in a minute."));
  }
}

// "Until March 3 instead", said to a question with a date in it.
export function redate(user, asked, deps, state) {
  const { task } = state;
  return confirm(user, { ...task.asked, until: asked.until, days: asked.days }, task.book, task.to, { ...state, task: null }, deps.today?.() || day(Date.now()));
}
export const canRedate = (task, c) => task?.step === 'confirm' && DATED.has(task.asked.kind) && !!(c?.until || c?.days > 0);
