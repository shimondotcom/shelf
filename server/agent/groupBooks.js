// What people hear when they join a group or are added to one: how many books they can borrow
// there, and, when they have none on Shelf yet, a request for some of theirs. It's always part of
// a message they get anyway, never one of its own.
// Always a photo, never a title (Shimon, 29 December 2026).
import { say, sayN } from './lang.js';

// Below this a group is "just getting started".
export const FEW = 10;

export const askForBooks = (lang, total) =>
  !total ? say(lang, 'Send me one photo of 5 of your books and get the group started.')
    : total < FEW ? say(lang, 'The group is just getting started. Send me one photo of 5 of your books and help it grow.')
      : say(lang, 'Send me one photo of 5 of your books and help the group grow.');

export const booksToBorrow = (lang, total) =>
  (total
    ? sayN(lang, total, 'There\'s {count} book you can borrow. Text "books" to see it.', 'There are {count} books you can borrow. Text "books" to see them.')
    : say(lang, 'Nobody has added books yet, so you can be the first.'));

// For a group that isn't open yet. goal: { goal, joined, left } (functions/shared/groupGoal.ts).
export const notOpenYet = (lang, goal) => sayN(lang, goal.left,
  '{joined} of {goal} friends are in. When {count} more joins, the group opens and you can all borrow from each other.',
  '{joined} of {goal} friends are in. When {count} more join, the group opens and you can all borrow from each other.', goal);
export const askToStart = (lang) => say(lang, "Send me one photo of 5 of your books, so they're ready when it opens.");
