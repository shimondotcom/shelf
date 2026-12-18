// The photo-to-library conversation, independent of the messaging channel.
//
//   handleMessage({ user, text, images }, deps) -> { replies: string[] }
//
// A photo goes through: vision model -> ISBNdb lookup -> books we're sure about are
// added straight away -> the rest are listed, numbered, for the person to confirm by
// text ("yes", "skip 2", "3 The Overstory"). Unconfirmed guesses are kept in the
// person's agent state until they answer or send another photo.
//
// deps:
//   identify(image)            -> { books: [{ title, author, visible_text, confidence }], unreadable_count }
//   lookup(queries, user)      -> [{ found, title, author, isbn13, ... }]   (bulkLookupBooks shape)
//   addBooks(user, books)       -> { added: [book], failed: [book] }
//   loadState(user) / saveState(user, state)
//   shelfUrl(user)              -> link to their shelf on the web
//   existingBooks(user)         -> optional; [{ title, author, isbn }] already on their shelf
//   signInLink(user)            -> optional; one-tap sign-in link, sent when they text "link"

import { parseConfirmation } from './parse.js';

const MAX_LISTED = 12;

const norm = (s) => String(s || '').toLowerCase().split(':')[0].replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Does the ISBNdb match plausibly name the same book the model read?
export function titlesAgree(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const tx = new Set(x.split(' ').filter((w) => w.length > 2));
  const ty = y.split(' ').filter((w) => w.length > 2);
  if (!tx.size || !ty.length) return false;
  const shared = ty.filter((w) => tx.has(w)).length;
  return shared / Math.max(tx.size, ty.length) >= 0.6;
}

const digits = (s) => String(s || '').replace(/[^0-9X]/gi, '');
const lastName = (a) => norm(a).split(' ').pop() || '';

// Is this book already on the person's shelf? Same ISBN, or the same title (ignoring
// subtitles) with no conflicting author.
export function isOnShelf(book, existing) {
  const isbns = [book.isbn13, book.isbn10, book.isbn].map(digits).filter(Boolean);
  return existing.some((e) => {
    if (isbns.length && isbns.includes(digits(e.isbn))) return true;
    if (norm(e.title) !== norm(book.title)) return false;
    return !e.author || !book.author || lastName(e.author) === lastName(book.author);
  });
}

const byline = (b) => (b.author ? `${b.title} by ${b.author}` : b.title);
const list = (books) => {
  const shown = books.slice(0, MAX_LISTED).map((b) => b.title);
  const more = books.length - shown.length;
  return shown.join(', ') + (more > 0 ? ` and ${more} more` : '');
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function describePending(pending) {
  const dupes = pending.filter((p) => p.duplicate).length;
  const fresh = pending.length - dupes;
  const lines = pending.map((p, i) => {
    if (p.duplicate) return `${i + 1}. ${p.match.title} is already on your shelf. Reply "add ${i + 1}" if this is a second copy.`;
    if (p.match) return `${i + 1}. ${byline(p.match)}?`;
    return `${i + 1}. "${p.guess.visible_text || p.guess.title}" (no match found)`;
  });
  let footer;
  if (fresh === 0) footer = dupes === 1 ? 'Reply N to skip it.' : 'Reply N to skip them all.';
  else if (pending.length === 1) footer = 'Reply Y to add it, N to skip, or text the right title.';
  else footer = `Reply Y to add ${dupes ? 'the new ones' : 'them all'}, "skip 2" to leave one out, or "2 The Real Title" to fix one.`;
  return [
    fresh === 0 ? 'Already on your shelf, so I left these out:' : `I wasn't sure about ${pending.length === 1 ? 'this one' : `these ${pending.length}`}:`,
    ...lines,
    '',
    footer,
  ].join('\n');
}

export async function handlePhoto(user, images, deps, state) {
  const found = [];
  let unreadable = 0;
  for (const image of images) {
    const r = await deps.identify(image);
    found.push(...r.books);
    unreadable += r.unreadable_count;
  }
  if (found.length === 0) {
    return {
      state,
      replies: ["I couldn't read any titles in that photo. Try again a bit closer, with the spines straight on and in good light."],
    };
  }

  const results = await deps.lookup(found.map((b) => ({ title: b.title, author: b.author })), user);
  const existing = deps.existingBooks ? await deps.existingBooks(user) : [];
  const sure = [];
  const unsure = [];
  const dupes = [];
  found.forEach((guess, i) => {
    const r = results[i];
    const match = r?.found ? r : null;
    if (match && isOnShelf(match, existing)) dupes.push({ guess, match, duplicate: true });
    else if (!match && isOnShelf(guess, existing)) return; // unverified guess that matches a book they have
    else if (match && guess.confidence === 'high' && titlesAgree(guess.title, match.title)) sure.push(match);
    else unsure.push({ guess, match });
  });

  const { added, failed } = sure.length ? await deps.addBooks(user, sure) : { added: [], failed: [] };
  const pending = [...(state.pending || []), ...unsure, ...dupes, ...failed.map((b) => ({ guess: { title: b.title, author: b.author, confidence: 'high' }, match: b }))];

  const parts = [];
  if (added.length) parts.push(`Added ${plural(added.length, 'book')} to your shelf: ${list(added)}.`);
  if (pending.length) parts.push(describePending(pending));
  if (unreadable > 0) parts.push(`I could also see ${plural(unreadable, 'book')} I couldn't read. A closer photo of those would help.`);
  if (!pending.length) parts.push(`See your shelf: ${deps.shelfUrl(user)}`);

  return { state: { ...state, pending }, replies: [parts.join('\n\n')] };
}

export async function handleConfirmation(user, text, deps, state) {
  const pending = state.pending || [];
  const { actions, understood } = parseConfirmation(text, pending.length);
  if (!understood) {
    return { state, replies: [`Sorry, I didn't follow. ${describePending(pending)}`] };
  }

  const decided = new Map(); // index -> { add: book } | { skip: true }
  // Specific numbers first, then "yes"/"no" for whatever is left.
  for (const a of actions) {
    if (a.kind === 'reject') decided.set(a.n - 1, { skip: true });
    if (a.kind === 'accept') {
      const p = pending[a.n - 1];
      decided.set(a.n - 1, p.match ? { add: p.match } : { add: { title: p.guess.title, author: p.guess.author } });
    }
  }
  const corrections = actions.filter((a) => a.kind === 'correct');
  if (corrections.length) {
    const looked = await deps.lookup(corrections.map((c) => ({ title: c.text })), user);
    corrections.forEach((c, i) => {
      const r = looked[i];
      decided.set(c.n - 1, { add: r?.found ? r : { title: c.text, author: '' } });
    });
  }
  const rest = actions.find((a) => a.kind === 'accept_rest' || a.kind === 'reject_rest');
  if (rest) {
    pending.forEach((p, i) => {
      if (decided.has(i)) return;
      if (rest.kind === 'reject_rest' || !p.match || p.duplicate) decided.set(i, { skip: true });
      else decided.set(i, { add: p.match });
    });
  }

  const ordered = [...decided.entries()].sort((a, b) => a[0] - b[0]).map(([, d]) => d);
  const toAdd = ordered.filter((d) => d.add).map((d) => d.add);
  const skipped = ordered.filter((d) => d.skip).length;
  const { added, failed } = toAdd.length ? await deps.addBooks(user, toAdd) : { added: [], failed: [] };
  const stillPending = pending.filter((_, i) => !decided.has(i));
  const leftover = [...stillPending, ...failed.map((b) => ({ guess: { title: b.title, author: b.author }, match: b }))];

  const parts = [];
  if (added.length) parts.push(`Added ${list(added)}.`);
  if (skipped && !added.length) parts.push(`Skipped ${skipped === 1 ? 'that one' : 'those'}.`);
  if (failed.length) parts.push(`I couldn't save ${list(failed)}. I'll keep ${failed.length === 1 ? 'it' : 'them'} on the list.`);
  if (leftover.length) parts.push(describePending(leftover));
  else parts.push(`That's everything. Send another photo any time, or see your shelf: ${deps.shelfUrl(user)}`);

  return { state: { ...state, pending: leftover }, replies: [parts.join('\n\n')] };
}

const WANTS_LINK = /^(link|web|website|site|login|log in|sign in|my shelf|shelf|open shelf)[.!?]*$/i;

const welcome = (user) => [
  `Hi${user.full_name ? ` ${user.full_name.split(' ')[0]}` : ''}, welcome to Shelf! Your number is your account, no app or password needed.`,
  'Text me a photo of your books, spines facing out, and I\'ll add them to your shelf. Up to about 20 books per photo works well.',
].join('\n\n');

const HELP = [
  "Hi, I'm Shelf. Text me a photo of your books, spines facing out, and I'll add them to your shelf.",
  'Up to about 20 books per photo works well. Send as many photos as you like.',
].join('\n');

export async function handleMessage({ user, text, images = [], isNew = false }, deps) {
  const state = (await deps.loadState(user)) || {};
  let out;
  if (isNew && !images.length) out = { state, replies: [welcome(user)] };
  else if (images.length) out = await handlePhoto(user, images, deps, state);
  else if (WANTS_LINK.test(String(text || '').trim()) && deps.signInLink) {
    out = { state, replies: [`Here's your shelf on the web (the link signs you in, so don't share it): ${await deps.signInLink(user)}`] };
  }
  else if (state.pending?.length && text?.trim()) out = await handleConfirmation(user, text, deps, state);
  else out = { state, replies: [HELP] };
  await deps.saveState(user, { ...out.state, updated_at: new Date().toISOString() });
  return { replies: out.replies };
}
