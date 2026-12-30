// Questions about someone's own books, groups and friends, and about Shelf as a whole: "how
// many books do I have?", "who has my Dune?", "what groups am I in?", "who's in Book Club?".
//
// The model only works out which question it is (classifyMessage in interpret.js). The
// numbers and names come from the database, and nobody's books are sent to the model.
// Privacy: people hear about their own loans, and what the website shows them about their own
// friends and groups; about everyone else, only Shelf's totals.
//
// deps:
//   myBooks(user)       -> [{ id, title, author, status, who, due }]   everything on their shelf
//   borrowedBooks(user) -> [{ id, title, who, due }]                   what they have from others
//   loanHistory(user)   -> [{ book_id, title, who, date, role }]       every loan, newest first; role: lender | borrower
//   shelfTotals()       -> { books, people }
//   openShelves(user)   -> [{ area, books, shelves: [] }]   what everyone signed in sees on the map (nearby.ts)
//   newPeople(user)     -> { zone, people: [{ name, waitlist, at }] }   for admins only
//   myGroups(user)      -> { groups: [{ id, name, admin, members, books, goal }], invited: [group names] }
//   groupMembers(user, id) -> [{ name, admin, me }]   name is '' when they never gave one
//   what account.js needs
//   myFriends(user)     -> { friends: [names], asking: [names] }   asking: waiting for this person's answer

import { emailKit } from '../shared/emailLanguage.js';
import { titlesAgree } from './conversation.js';
import { notOpenYet } from './groupBooks.js';
import { say, sayN } from './lang.js';
import { sameName } from './tasks.js';
import { ACCOUNT_TOPICS, handleAccount } from './account.js';
import { signupsText } from './adminUpdates.js';

const MOST = 15;
const FEW = 10; // past loans, when they mostly asked for the number

// Might be such a question, though it also looks like another command ("which books do I
// have?" isn't "which books are there?") or a title. The model makes the final call.
const MAYBE = new RegExp([
  String.raw`\bhow many\b.*\bbooks?\b`,
  String.raw`\b(?:what|which) (?:of my )?books (?:do i (?:have|own|list|lend)|have i|am i|did i)\b`,
  String.raw`\bmy (?:copy|books?)\b`,
  String.raw`\b(?:what|which|any) (?:of my )?books? (?:are |is |am i )?(?:late|overdue|due|hidden|private)\b`,
  // One word is enough for these.
  String.raw`^(?:my )?(?:borrow |friend )?(?:requests?|notifications?|settings|account|deposits|waitlists?)[?.! ]*$`, '^(?:בקשות(?: השאלה| חברות)?|התראות|הגדרות|פיקדונות|רשימת המתנה)[?.! ]*$',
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

export const TOPICS = ['my_books', 'my_book', 'lent_out', 'borrowed', 'loans', 'lent_before', 'borrowed_before', 'shelf_total', 'open_shelves', 'my_groups', 'my_group', 'my_friends', 'new_people', ...ACCOUNT_TOPICS];

const short = (t) => String(t).split(':')[0].trim();

// "the TLV book swap group" is "TLV Book Swap": every word of one is in the other.
const words = (s) => (String(s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !['the', 'group', 'קבוצה', 'קבוצת'].includes(w));
const within = (a, b) => a.length > 0 && a.every((w) => b.includes(w));
export function groupNamed(name, groups) {
  const said = words(name);
  const exact = groups.filter((g) => words(g.name).join(' ') === said.join(' '));
  return exact.length ? exact : groups.filter((g) => within(said, words(g.name)) || within(words(g.name), said));
}

// Names in a list, and how many more there are, or never gave a name.
function nameLines(lang, people) {
  const named = people.filter((p) => p.name);
  const lines = named.slice(0, MOST).map((p) => `• ${p.name}${p.admin ? ` (${say(lang, 'admin')})` : ''}`);
  if (named.length > MOST) lines.push(say(lang, 'And {count} more.', { count: named.length - MOST }));
  const nameless = people.length - named.length;
  if (nameless) lines.push(sayN(lang, nameless, '{count} person without a name on Shelf.', '{count} people without a name on Shelf.'));
  return lines;
}

async function aboutFriends(lang, user, person, deps) {
  const { friends, asking } = await deps.myFriends(user);
  if (person) {
    const hits = friends.filter((n) => sameName(person, n));
    if (hits.length) return [say(lang, 'Yes, {name} is your friend on Shelf.', { name: hits.join(', ') })];
    return [say(lang, "I don't see {name} among your friends on Shelf.", { name: person })];
  }
  return [
    ...(friends.length
      ? [sayN(lang, friends.length, '👥 You have {count} friend on Shelf:', '👥 You have {count} friends on Shelf:'), ...nameLines(lang, friends.map((name) => ({ name })))]
      : [say(lang, 'No friends yet.'), say(lang, 'To borrow from friends, text "invite" and forward my message to them. Their books show up here as they join.')]),
    asking.length ? say(lang, 'Waiting for your yes or no to be friends: {names}.', { names: asking.join(', ') }) : '',
  ];
}

async function aboutGroups(lang, user, { topic, group_name: named = '', person = '' }, deps) {
  const { groups, invited } = await deps.myGroups(user);
  const asked = topic === 'my_group' ? (named ? groupNamed(named, groups) : groups) : [];
  if (asked.length === 1) {
    const [g] = asked;
    const members = await deps.groupMembers(user, g.id);
    if (person) {
      const hits = members.filter((m) => m.name && sameName(person, m.name));
      return [hits.length ? say(lang, 'Yes, {name} is in {group}.', { name: hits.map((m) => m.name).join(', '), group: g.name })
        : say(lang, "I don't see {name} in {group}.", { name: person, group: g.name })];
    }
    const others = members.filter((m) => !m.me).sort((a, b) => !!b.admin - !!a.admin);
    return [
      others.length ? sayN(lang, others.length, '👥 {group} has you and {count} other member:', '👥 {group} has you and {count} other members:', { group: g.name })
        : say(lang, "👥 You're the only one in {group} so far.", { group: g.name }),
      ...nameLines(lang, others),
      g.goal ? notOpenYet(lang, g.goal) : '',
      g.admin ? say(lang, "You're an admin, and I tell you when someone joins.") : '',
      say(lang, 'Books in the group: {count}.', { count: g.books }),
      say(lang, "It's private: only people with an invitation can join."),
    ];
  }
  const waiting = invited.length ? say(lang, "You're also invited to: {names}.", { names: invited.join(', ') }) : '';
  const missing = named && !asked.length ? say(lang, "I don't see a group called {name} among yours.", { name: named }) : '';
  if (!groups.length) return [say(lang, 'You\'re not in any groups yet. Text "start a group for" and a name to make one.'), waiting];
  return [
    missing,
    sayN(lang, groups.length, "👥 You're in {count} group:", "👥 You're in {count} groups:"),
    ...groups.slice(0, MOST).map((g) => `• ${g.name} (${[sayN(lang, g.members, '{count} member', '{count} members'), g.admin && say(lang, "you're an admin")].filter(Boolean).join(', ')})`),
    groups.length > MOST ? say(lang, 'And {count} more.', { count: groups.length - MOST }) : '',
    waiting,
    topic === 'my_group' ? say(lang, "To see who's in one, ask me with its name.") : '',
  ];
}

export async function handleAbout(user, { topic, title = '', author = '', since = '', to = '', group_name = '', person = '' }, deps, state) {
  const { lang } = user;
  const answer = (...lines) => ({ kind: 'about', state, replies: [lines.filter(Boolean).join('\n')] });
  const name = (b) => (b.who ? say(lang, b.who) : say(lang, 'A member'));
  // "• Dune (Sam, due Jan 12)"
  const list = (books) => {
    const lines = books.slice(0, MOST).map((b) => {
      const late = String(b.due || '').slice(0, 10) < new Date().toISOString().slice(0, 10);
      const due = b.due ? say(lang, late ? 'overdue since {date}' : 'due {date}', { date: emailKit(lang).formatDate(b.due, { day: 'numeric', month: 'short' }) }) : '';
      return `• ${short(b.title)} (${[name(b), due].filter(Boolean).join(', ')})`;
    });
    if (books.length > MOST) lines.push(say(lang, 'And {count} more.', { count: books.length - MOST }));
    return lines;
  };

  if (ACCOUNT_TOPICS.includes(topic)) return handleAccount(user, topic, deps, state);
  if (topic === 'my_friends') return answer(...await aboutFriends(lang, user, person, deps));
  if (['my_groups', 'my_group'].includes(topic)) return answer(...await aboutGroups(lang, user, { topic, group_name, person }, deps));

  // Who joined is only for Shelf's admins, who see it on the admin page. Others get the totals.
  if (topic === 'new_people' && user.role === 'admin' && deps.newPeople) {
    const { zone, people } = await deps.newPeople(user);
    return { ...answer(signupsText(people, lang, { since, to, zone })), hush: true };
  }

  if (topic === 'open_shelves' && deps.openShelves) {
    const areas = await deps.openShelves(user);
    const count = areas.reduce((n, a) => n + a.shelves.length, 0);
    const rest = say(lang, 'Everyone else shares with their friends and private groups.');
    if (!count) return answer(say(lang, 'Nobody has opened their shelf to readers nearby yet.'), rest);
    return answer(
      sayN(lang, count, '🗺️ {count} shelf is open to readers nearby so far:', '🗺️ {count} shelves are open to readers nearby so far:'),
      ...areas.slice(0, FEW).map((a) => sayN(lang, a.books, '• {area}: {count} book', '• {area}: {count} books', { area: a.area })),
      areas.length > FEW ? say(lang, 'And {count} more.', { count: areas.length - FEW }) : '',
      rest,
    );
  }

  if (['shelf_total', 'open_shelves', 'new_people'].includes(topic)) {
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
