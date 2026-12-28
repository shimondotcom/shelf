// Temporary, previews only: does the model read answers to the shelf list right?
import { interpretShelf } from '../../server/agent/interpret.js';
import { readShelf } from '../../server/agent/shelfPhoto.js';
const BOOKS = [['The Left Hand of Darkness', 'Ursula K. Le Guin'], ['When Women Were Dragons', 'Kelly Barnhill'], ['Great Peacemakers', 'Beller'], ['Emma', 'Jane Austen'], ['3000 Years of Love', 'Love'], ['Sacred Pleasure', 'Riane Eisler']]
  .map(([title, author], i) => ({ n: i + 1, title, author }));
const BEFORE = ['Yes but 5 is by loye not love', '5 is by David Loye', '5 is wrong', 'the third one is actually War and Peace', '5 author is Loye, and leave out the dragons one', 'מספר 5 זה של דוד לוי', "4 is Dune but don't add the rest yet, I'm still checking", 'how do I lend a book?', 'everything looks right except the last one', 'no 5 is by loye'];
const AFTER = ['5 is by loye not love', '3 should not be there', 'I gave 2 books to Dana', 'number 4 is Persuasion', 'who has 1984?', "I'm on page 40"];
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'preview') return res.status(404).end();
  const run = (list, added) => Promise.all(list.map(async (t) => [t, readShelf(t, 6) || await interpretShelf(t, BOOKS, { added }).catch((e) => e.message)]));
  const [before, after] = await Promise.all([run(BEFORE, false), run(AFTER, true)]);
  res.json({ before, after });
}
