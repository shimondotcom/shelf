// Temporary, preview only: made-up answers to a made-up list. Removed before merging.
import { interpretShelf } from '../../server/agent/interpret.js';
export const maxDuration = 120;
const books = [['Piranesi', 'Susanna Clarke'], ['Sapiens', 'Yuval Noah Harari'], ['Middlemarch', 'George Eliot'], ['Emma', 'Jane Austen'], ['3,000 Years of Love', 'David Love']].map(([title, author], i) => ({ n: i + 1, title, author }));
const CASES = [
  [false, 'Yes, but there are a few mistakes.'], [false, 'There are some mistakes here'], [false, 'Some of these are wrong, can I fix it?'],
  [false, 'Yes. Number five is by Loye, not Love.'], [false, 'do I say yes even if one is wrong?'], [false, 'יש פה כמה טעויות'],
  [true, 'There are some mistakes.'], [true, 'Okay so number five is by David Loye, not Love. And the third one is actually Silas Marner.'],
  [true, 'The Emma one is really Persuasion'], [true, 'Number two is not mine, take it off'], [true, 'who has Dune?'], [true, 'Add Dune to my shelf'],
  [true, 'מספר חמש זה של דוד לוי, לא לאב'], [true, 'how do I invite a friend?'], [true, 'I gave Dana Sapiens yesterday'], [true, "I'm on page 5 of Emma"], [true, 'Dana has my Emma'], [true, 'I lent number 2 to Dana'], [true, 'I finished Piranesi'], [true, "I don't own Emma anymore"], [true, 'great, that was easy'], [true, 'one of them is wrong'],
];
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  res.json(await Promise.all(CASES.map(async ([added, text]) => [added, text, await interpretShelf(text, books, { added }).catch((e) => e.message)])));
}
