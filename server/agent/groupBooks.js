// What people hear when they join a group or are added to one: how many books they can borrow
// there, and, when they have none on Shelf yet, a request for some of theirs. It's always part of
// a message they get anyway, never one of its own.
//
// Someone who joins with the group's link is new, so they're asked only for one title
// (askForOne; addBook.js reads the answer). People already on Shelf are asked for a photo of 5.
import { say, sayN } from './lang.js';

// Below this a group is "just getting started".
export const FEW = 10;

export const askForBooks = (lang, total) =>
  !total ? say(lang, 'Send me one photo of 5 of your books and get the group started.')
    : total < FEW ? say(lang, 'The group is just getting started. Send me one photo of 5 of your books and help it grow.')
      : say(lang, 'Send me one photo of 5 of your books and help the group grow.');

export const askForOne = (lang, total) =>
  !total ? say(lang, "Text me the title of one book you'd lend and get the group started.")
    : total < FEW ? say(lang, "The group is just getting started. Text me the title of one book you'd lend and help it grow.")
      : say(lang, "Text me the title of one book you'd lend and help the group grow.");

export const booksToBorrow = (lang, total) =>
  (total
    ? sayN(lang, total, 'There\'s {count} book you can borrow. Text "books" to see it.', 'There are {count} books you can borrow. Text "books" to see them.')
    : say(lang, 'Nobody has added books yet, so you can be the first.'));
