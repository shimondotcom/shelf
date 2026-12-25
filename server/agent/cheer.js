// Dewey's warm lines, shared by whatever he answers. A different one each time, from `turn`.
import { minutesIn, sureZone } from '../shared/nudges.js';
import { say, sayN } from './lang.js';

const at = (list, turn) => list[Math.abs(turn || 0) % list.length];

const CHEERS = [
  (lang) => [say(lang, 'Nice job!'), '🎉'],
  (lang) => [say(lang, 'Way to go!'), '👏'],
  (lang) => [say(lang, 'Look at you go!'), '💪'],
  (lang) => [say(lang, 'Well done!'), '🙌'],
  (lang) => [say(lang, "You're on a roll!"), '✨'],
  (lang) => [say(lang, 'Love it!'), '📚'],
];
// "Nice job! 7 more pages 🎉"
export function cheer(turn, gained, lang) {
  const [words, emoji] = at(CHEERS, turn)(lang);
  return `${words} ${sayN(lang, gained, '{count} more page', '{count} more pages')} ${emoji}`;
}

const DAY = [
  (lang) => say(lang, "That's great, keep reading 🐛📚"),
  (lang) => say(lang, 'Enjoy the next pages 🐛📖'),
  (lang) => say(lang, 'Happy reading 🐛📚'),
  (lang) => say(lang, 'Enjoy it, in your inside voice 🤫📖'),
];
const NIGHT = [
  (lang) => say(lang, 'Sleep well, see you tomorrow 🌙'),
  (lang) => say(lang, 'Good night, see you tomorrow 🌙📚'),
  (lang) => say(lang, 'Shh, the library is closing. See you tomorrow 🌙'),
];
// The last words of a reply. Good night only where we know what time it is for them.
export function seeOff(user, turn, now = new Date()) {
  const zone = sureZone(user);
  const hour = zone ? minutesIn(zone, now) / 60 : 12;
  return at(hour >= 21 || hour < 4 ? NIGHT : DAY, turn)(user.lang);
}

// A few happy words at the end of good news: books added, a loan, a book back home. One short
// phrase on the same line, and never on errors, reminders, deposits or anything taken away.
const GOOD_NEWS = {
  added: [(l) => `${say(l, 'Great pick!')} 🤓`, (l) => `${say(l, 'Lovely one!')} 😍`, (l) => `${say(l, 'Good taste!')} 😎`, (l) => `${say(l, 'Stamped and shelved!')} 📇`],
  added_many: [(l) => `${say(l, 'Your shelf is looking great!')} 😍`, (l) => `${say(l, 'What a collection!')} 🤩`],
  lend: [(l) => `${say(l, 'Happy lending!')} 🤗`],
  got_back: [(l) => `${say(l, 'Welcome home, book!')} 📖`],
  gave_back: [(l) => `${say(l, "You're a great borrower!")} 🙌`],
  kind: [(l) => `${say(l, "That's kind of you!")} 💛`],
  approve: [(l) => `${say(l, "You just made someone's day!")} 💛`],
  asked: [(l) => `${say(l, 'Fingers crossed!')} 🤞`],
  friends: [(l) => `${say(l, 'Hooray!')} 🎉`],
};

// `about` (a title) picks the phrase, so different books get different ones.
export function warm(lang, text, what, about = '') {
  const lines = GOOD_NEWS[what];
  return `${text} ${lines[[...String(about)].reduce((n, c) => n + c.codePointAt(0), 0) % lines.length](lang)}`;
}
