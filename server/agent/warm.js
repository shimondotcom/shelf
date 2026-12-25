// A few happy words at the end of good news: books added, a loan, a book back home. One short
// phrase, on the same line, and never on errors, reminders, deposits or anything taken away.
// Cheers for reading further are in reading.js.
import { say } from './lang.js';

const LINES = {
  added: [(l) => `${say(l, 'Great pick!')} 🤓`, (l) => `${say(l, 'Lovely one!')} 😍`, (l) => `${say(l, 'Good taste!')} 😎`],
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
  const lines = LINES[what];
  return `${text} ${lines[[...String(about)].reduce((n, c) => n + c.codePointAt(0), 0) % lines.length](lang)}`;
}
