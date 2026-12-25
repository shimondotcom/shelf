// Questions about someone's own books, and about Shelf as a whole: "how many books do I
// have?", "who has my Dune?", "what am I borrowing?", "how many books are on Shelf?".
//
// The model only works out which question it is (classifyMessage in interpret.js). The
// numbers and names come from the database, and nobody's books are sent to the model.
// Privacy: people hear about their own loans; about everyone else, only Shelf's totals.
//
// deps:
//   myBooks(user)       -> [{ id, title, author, status, who, due }]   everything on their shelf
//   borrowedBooks(user) -> [{ id, title, who, due }]                   what they have from others
//   loanHistory(user)   -> [{ book_id, title, who, date, role }]       every loan, newest first; role: lender | borrower
//   shelfTotals()       -> { books, people }

import { emailKit } from '../shared/emailLanguage.js';
import { titlesAgree } from './conversation.js';
import { say, sayN } from './lang.js';

const MOST = 15;
const FEW = 10; // past loans, when they mostly asked for the number

// Might be such a question, though it also looks like another command ("which books do I
// have?" isn't "which books are there?") or a title. The model makes the final call.
const MAYBE = new RegExp([
  String.raw`\bhow many\b.*\bbooks?\b`,
  String.raw`\b(?:what|which) (?:of my )?books (?:do i (?:have|own|list|lend)|have i|am i|did i)\b`,
  String.raw`\bmy (?:copy|books?)\b`,
  'כמה ספרים', String.raw`(?:איזה|אילו|מה) ספרים (?:יש לי|השאלתי|שאלתי|לקחתי)`, 'הספרים? שלי',
  'cu[aá]ntos libros', String.raw`\bmis? libros?\b`,
  'combien de livres', String.raw`\b(?:mes livres|mon livre)\b`,
  'wie ?viele b[uü]cher', String.raw`\bmeine?[nrms]? b(?:uch|[uü]cher)\b`,
  'quantos livros', String.raw`\bmeus? livros?\b`,
  String.raw`كم .*(?:كتاب|كتب)`, 'كتبي|كتابي',
  'कितनी (?:किताब|पुस्तक)', 'मेरी (?:किताब|पुस्तक)',
  '多少.*书|几本书|我的书',
].join('|'), 'i');
export const maybeAbout = (text) => MAYBE.test(String(text || ''));

export const TOPICS = ['my_books', 'my_book', 'lent_out', 'borrowed', 'loans', 'lent_before', 'borrowed_before', 'shelf_total'];

const short = (t) => String(t).split(':')[0].trim();

export async function handleAbout(user, { topic, title = '', author = '', since = '', to = '' }, deps, state) {
  const { lang } = user;
  const answer = (...lines) => ({ kind: 'about', state, replies: [lines.filter(Boolean).join('\n')] });
  const name = (b) => (b.who ? say(lang, b.who) : say(lang, 'A member'));
  // "• Dune (Sam, due Jan 12)"
  const list = (books) => {
    const lines = books.slice(0, MOST).map((b) => {
      const due = b.due ? say(lang, 'due {date}', { date: emailKit(lang).formatDate(b.due, { day: 'numeric', month: 'short' }) }) : '';
      return `• ${short(b.title)} (${[name(b), due].filter(Boolean).join(', ')})`;
    });
    if (books.length > MOST) lines.push(say(lang, 'And {count} more.', { count: books.length - MOST }));
    return lines;
  };

  if (topic === 'shelf_total') {
    const { books, people } = await deps.shelfTotals();
    return answer(sayN(lang, books, '📚 Shelf has {count} book so far.', '📚 Shelf has {count} books so far, from {people} people.', { people }));
  }

  const lentLines = (out) => (out.length
    ? [sayN(lang, out.length, '{count} of your books is lent out:', '{count} of your books are lent out:'), ...list(out)]
    : [say(lang, 'None of your books are lent out right now.')]);
  const borrowedLines = (books) => (books.length
    ? [sayN(lang, books.length, "You're borrowing {count} book:", "You're borrowing {count} books:"), ...list(books)]
    : [say(lang, "You're not borrowing any books right now.")]);

  // "How many books did I lend this year?": past loans count too, and a book lent twice counts once.
  if (deps.loanHistory && ['lent_before', 'borrowed_before'].includes(topic)) {
    const lent = topic === 'lent_before';
    const [from, until] = [since, to].map((d) => (/^\d{4}-\d\d-\d\d$/.test(d || '') && !Number.isNaN(Date.parse(d)) ? d : ''));
    const books = new Map();
    for (const l of await deps.loanHistory(user)) {
      if ((l.role === 'lender') !== lent || (from && l.date < from) || (until && l.date > until)) continue;
      const b = books.get(l.book_id) || { title: l.title, who: new Set() };
      if (l.who) b.who.add(say(lang, l.who));
      books.set(l.book_id, b);
    }
    if (!books.size) return answer(say(lang, "I don't have any loans on record for that time."));
    const day = (d) => emailKit(lang).formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
    const over = until && until < new Date().toISOString().slice(0, 10);
    const when = over ? ` (${[from && day(from), day(until)].filter(Boolean).join(' – ')})` : from ? ` (${say(lang, 'since {date}', { date: day(from) })})` : '';
    const vars = { when };
    const shown = [...books.values()];
    return answer(
      lent ? sayN(lang, shown.length, "📚 You've lent out {count} book{when}:", "📚 You've lent out {count} books{when}:", vars)
        : sayN(lang, shown.length, "📚 You've borrowed {count} book{when}:", "📚 You've borrowed {count} books{when}:", vars),
      ...shown.slice(0, FEW).map((b) => `• ${short(b.title)}${b.who.size ? ` (${[...b.who].join(', ')})` : ''}`),
      shown.length > FEW ? say(lang, 'And {count} more.', { count: shown.length - FEW }) : '',
    );
  }

  if (topic === 'borrowed') return answer(...borrowedLines(await deps.borrowedBooks(user)));

  const mine = await deps.myBooks(user);
  const out = mine.filter((b) => b.status === 'checked_out');
  if (topic === 'lent_out') return answer(...lentLines(out));
  // "On loan" can mean either way round.
  if (topic === 'loans') return answer(...lentLines(out), ...borrowedLines(await deps.borrowedBooks(user)));

  if (topic === 'my_book' && title) {
    const copies = mine.filter((b) => titlesAgree(title, b.title));
    const lent = copies.filter((b) => b.status === 'checked_out');
    if (lent.length) return answer(...lentLines(lent));
    return answer(copies.length
      ? say(lang, '{title} is on your shelf, and nobody is borrowing it.', { title: short(copies[0].title) })
      : say(lang, "I don't see {title} on your shelf.", { title }));
  }

  if (author && mine.length) {
    const words = author.toLowerCase().split(/\s+/);
    const by = mine.filter((b) => words.every((w) => String(b.author).toLowerCase().includes(w)))
      .concat(words.length > 1 ? mine.filter((b) => !words.every((w) => String(b.author).toLowerCase().includes(w)) && String(b.author).toLowerCase().split(/\s+/).pop() === words.at(-1)) : []);
    if (!by.length) return answer(say(lang, "I don't see any books by {author} on your shelf.", { author }));
    return answer(sayN(lang, by.length, 'You have {count} book by {author}:', 'You have {count} books by {author}:', { author }),
      ...by.slice(0, MOST).map((b) => `• ${short(b.title)}${b.status === 'checked_out' ? ` (${name(b)})` : ''}`),
      by.length > MOST ? say(lang, 'And {count} more.', { count: by.length - MOST }) : '');
  }

  if (!mine.length) return answer(say(lang, "You have no books on your shelf yet. Send me a photo of some, covers or backs, and I'll add them."));
  const personal = mine.filter((b) => b.status === 'personal').length;
  return answer(
    sayN(lang, mine.length, '📚 You have {count} book on your shelf.', '📚 You have {count} books on your shelf.'),
    say(lang, 'Free to lend: {free}. Lent out: {out}.', { free: mine.length - out.length - personal, out: out.length }),
    personal ? say(lang, 'Not for lending: {count}.', { count: personal }) : '',
  );
}
