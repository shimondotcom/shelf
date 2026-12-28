// The weekly list of new books from friends and groups: its words, and turning it off and on.
// functions/shared/newBooks.ts picks the books; sendWeeklyDigest and sendReadingWeek send it.
import { say } from './lang.js';
import { toEnglish } from './words.js';

const SHOWN = 3;
export const WEEKLY_LIST = ['books_off', 'books_on'];

const LIST = '(?:the |my )?weekly (?:book )?list(?: of (?:new )?books)?';
const STOP = new RegExp(`^(?:(?:stop|cancel|no more|turn off) ${LIST}|(?:להפסיק|תפסיק|תפסיקו|בלי|לבטל) (?:את )?(?:ה)?רשימה (?:ה)?שבועית)[\\s.!]*$`, 'i');
const START = new RegExp(`^(?:(?:start|resume|turn on) ${LIST}|(?:להפעיל|להחזיר|תפעיל|תפעילו) (?:את )?(?:ה)?רשימה (?:ה)?שבועית)[\\s.!]*$`, 'i');

export function weeklyListCommand(text) {
  const t = String(toEnglish(text)?.text || text || '').trim();
  return STOP.test(t) ? 'books_off' : START.test(t) ? 'books_on' : null;
}

const short = (title, max) => {
  const main = String(title || '').split(':')[0].trim();
  return main.length > max ? `${main.slice(0, max - 1).trim()}…` : main;
};
const owner = (b, lang) => short(say(lang, b.owner), 22);

// For someone who wrote to Dewey in the last 24 hours.
export function newBooksText(books, lang) {
  const more = books.length - SHOWN;
  return [
    say(lang, '📚 New books you can borrow this week, from your friends and groups:'),
    ...books.slice(0, SHOWN).map((b) => `• ${short(b.title, 60)} (${owner(b, lang)})`),
    more > 0 && say(lang, '…and {count} more', { count: more }),
    '',
    say(lang, 'To see them, text "books". Don\'t want this weekly list? Text "stop weekly list".'),
  ].filter((line) => line !== false).join('\n');
}

// The same on one line, for the WhatsApp template: at most 200 characters (cleanVar).
export function newBooksList(books, lang) {
  const shown = books.slice(0, SHOWN);
  const more = books.length - shown.length;
  return [
    shown.map((b) => `"${short(b.title, 30)}" (${owner(b, lang)})`).join(', '),
    more > 0 && say(lang, 'and {count} more', { count: more }),
  ].filter(Boolean).join(' ');
}

// For someone the weekly message couldn't reach, under the answer to whatever they wrote.
export const missedLine = (books, lang) => say(lang, '📚 By the way, there are new books you can borrow: {books}. To see them all, text "books".', { books: newBooksList(books, lang) });

// kind: 'books_off' or 'books_on'. user.lang is the language to answer in.
export async function setWeeklyList(user, kind, entities) {
  await entities.User.update(user.id, { new_books_off: kind === 'books_off' ? true : null });
  return kind === 'books_off'
    ? say(user.lang, 'OK, no more weekly list of new books. To get it again, text "start weekly list".')
    : say(user.lang, '✓ Once a week I\'ll tell you what\'s new from your friends and groups. If nothing is, I\'ll leave you alone.');
}
