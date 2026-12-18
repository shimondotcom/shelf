// The photo-to-library conversation, independent of the messaging channel.
//
//   handleMessage({ user, text, images, audio, isNew }, deps) -> { replies: string[] }
//
// A photo goes through: vision model (titles, and ISBNs when the backs are showing)
// -> catalogue lookup (ISBNdb) -> then each book is one of:
//   - matched and sure: added with full details
//   - read clearly but not in the catalogue: added anyway, with a crop of the photo as
//     its cover, flagged needs_isbn; a later photo of its back fills in the details
//   - already on the shelf: skipped (or, if it was flagged needs_isbn, filled in)
//   - unsure: listed briefly for the person to sort out in their own words, typed or
//     as a voice note ("yes", "skip 2", "the second one is Pirkei Avot by Steinsaltz")
//
// deps:
//   identify(image)                 -> { books: [{ title, author, isbn, visible_text, confidence, box }], unreadable_count }
//   lookup(queries, user)           -> [{ found, title, author, isbn13, ... }]   (bulkLookupBooks shape)
//   lookupIsbn(isbns, user)         -> optional; [{ found, ... }] exact lookups by ISBN
//   addBooks(user, books)           -> { added: [book], failed: [book] }
//   cropCover(image, box, user)     -> optional; public URL of that book cut out of the photo
//   updateBook(id, details, user)   -> optional; fill in a needs_isbn book
//   existingBooks(user)             -> optional; [{ id, title, author, isbn, needs_isbn }] already on their shelf
//   interpret(text, pending, dupes) -> optional; LLM reading of a free-form reply (see interpret.js)
//   transcribe(audio)               -> optional; voice note -> text
//   loadState(user) / saveState(user, state)
//   shelfUrl(user)                  -> link to their shelf on the web
//   signInLink(user)                -> optional; one-tap sign-in link, sent when they text "link"

import { parseConfirmation } from './parse.js';
import { validIsbn } from './isbn.js';

export { validIsbn };

const MAX_LISTED = 12;

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
const decode = (s) => String(s || '').replace(/&(amp|quot|#39|apos|lt|gt|nbsp);/g, (m) => ENTITIES[m]).trim();
const NO_AUTHOR = /^(not stated|unknown|n\/?a|none|various|anonymous)$/i;
// ISBNdb data is messy: HTML entities in titles, "Not Stated" as an author.
export function tidy(b) {
  if (!b) return b;
  const author = decode(b.author);
  return { ...b, title: decode(b.title), author: NO_AUTHOR.test(author) ? '' : author };
}

const norm = (s) => decode(s).toLowerCase().split(':')[0].replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

// Does the catalogue match plausibly name the same book the model read?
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

const digits = (s) => String(s || '').replace(/[^0-9X]/gi, '').toUpperCase();
const lastName = (a) => norm(a).split(' ').pop() || '';

// The book on the person's shelf that this one is, if any: same ISBN, or the same
// title (ignoring subtitles) with no conflicting author.
export function findOnShelf(book, existing) {
  const isbns = [book.isbn13, book.isbn10, book.isbn].map(digits).filter(Boolean);
  return existing.find((e) => {
    if (isbns.length && isbns.includes(digits(e.isbn))) return true;
    if (norm(e.title) !== norm(book.title)) return false;
    return !e.author || !book.author || lastName(e.author) === lastName(book.author);
  }) || null;
}
export const isOnShelf = (book, existing) => !!findOnShelf(book, existing);

const key = (b) => {
  const isbn = digits(b.isbn13 || b.isbn10 || b.isbn);
  return isbn.length >= 10 ? isbn : `${norm(b.title)}|${lastName(b.author)}`;
};
const byline = (b) => (b.author ? `${b.title} by ${b.author}` : b.title);
const list = (books) => {
  const shown = books.slice(0, MAX_LISTED).map((b) => b.title);
  const more = books.length - shown.length;
  return shown.join(', ') + (more > 0 ? ` and ${more} more` : '');
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function describePending(pending) {
  const lines = pending.map((p, i) =>
    p.match ? `${i + 1}. ${byline(p.match)}?` : `${i + 1}. "${p.guess.visible_text || p.guess.title}" (couldn't make it out)`);
  const anyGuess = pending.some((p) => p.match);
  return [
    `Not sure about ${pending.length === 1 ? 'this one' : `these ${pending.length}`}:`,
    ...lines,
    '',
    anyGuess
      ? 'Say yes to add the ones with a ?, or just tell me what they are, typed or as a voice note. Say skip to drop them.'
      : 'Tell me what they are, typed or as a voice note, or say skip.',
  ].join('\n');
}

async function lookupAll(guesses, user, deps) {
  const results = new Array(guesses.length).fill(null);
  const byIsbn = deps.lookupIsbn ? guesses.map((g, i) => [i, validIsbn(g.isbn)]).filter(([, isbn]) => isbn) : [];
  if (byIsbn.length) {
    const found = await deps.lookupIsbn(byIsbn.map(([, isbn]) => isbn), user);
    byIsbn.forEach(([i], j) => { if (found[j]?.found) results[i] = { ...tidy(found[j]), via: 'isbn' }; });
  }
  const rest = guesses.map((g, i) => [i, g]).filter(([i]) => !results[i]);
  if (rest.length) {
    const found = await deps.lookup(rest.map(([, g]) => ({ title: g.title, author: g.author })), user);
    rest.forEach(([i], j) => { if (found[j]?.found) results[i] = { ...tidy(found[j]), via: 'title' }; });
  }
  return results;
}

export async function handlePhoto(user, images, deps, state) {
  const found = [];
  let unreadable = 0;
  const prepared = [];
  for (const [imageIndex, image] of images.entries()) {
    const r = await deps.identify(image);
    prepared[imageIndex] = r.image || image; // full-resolution JPEG, for cropping covers
    found.push(...r.books.map((b) => ({ ...b, imageIndex })));
    unreadable += r.unreadable_count;
  }
  if (found.length === 0) {
    return {
      state,
      replies: ["I couldn't read any books in that photo. Try a bit closer, in good light. Photos of the backs, where the ISBN barcodes are, work best."],
    };
  }

  const results = await lookupAll(found, user, deps);
  const existing = deps.existingBooks ? await deps.existingBooks(user) : [];
  const seen = new Set((state.pending || []).map((p) => key(p.match || p.guess)));
  const sure = [];
  const clear = []; // read clearly, not in the catalogue
  const unsure = [];
  const dupes = [];
  const completed = []; // needs_isbn books we can now fill in
  found.forEach((guess, i) => {
    let match = results[i];
    // A title search that came back with a different book is no match at all.
    if (match?.via === 'title' && !titlesAgree(guess.title, match.title)) match = null;
    const book = match || guess;
    const k = key(book);
    if (seen.has(k)) return; // the same book twice in one photo
    seen.add(k);
    const mine = findOnShelf(book, existing) || (match && findOnShelf(guess, existing));
    if (mine) {
      if (mine.needs_isbn && match && deps.updateBook) completed.push({ id: mine.id, details: match });
      else dupes.push(tidy(book));
    } else if (match && (match.via === 'isbn' || guess.confidence === 'high')) sure.push(match);
    else if (!match && guess.confidence === 'high') clear.push(guess);
    else unsure.push({ guess, match });
  });

  // Books we can read but the catalogue doesn't know: keep them, with a picture.
  const homemade = [];
  for (const g of clear) {
    const cover = deps.cropCover && g.box ? await deps.cropCover(prepared[g.imageIndex], g.box, user).catch(() => null) : null;
    homemade.push({ title: g.title, author: g.author, cover_image: cover || undefined, needs_isbn: true });
  }

  const { added, failed } = sure.length || homemade.length ? await deps.addBooks(user, [...sure, ...homemade]) : { added: [], failed: [] };
  const filled = [];
  for (const c of completed) {
    try { await deps.updateBook(c.id, c.details, user); filled.push(c.details); } catch (e) { console.error('agent updateBook', e.message); }
  }
  const pending = [...(state.pending || []), ...unsure, ...failed.map((b) => ({ guess: { title: b.title, author: b.author }, match: b.needs_isbn ? null : b }))];

  const addedFull = added.filter((b) => !b.needs_isbn);
  const addedBare = added.filter((b) => b.needs_isbn);
  const parts = [];
  if (addedFull.length) parts.push(`Added ${plural(addedFull.length, 'book')}: ${list(addedFull)}.`);
  if (addedBare.length) {
    parts.push(`Also added ${list(addedBare)}, but I couldn't find ${addedBare.length === 1 ? 'it' : 'them'} in the book catalogue, so ${addedBare.length === 1 ? 'it has' : 'they have'} no details yet. When you can, send a photo of the back (the ISBN barcode) and I'll fill them in.`);
  }
  if (filled.length) parts.push(`Filled in the details for ${list(filled)}.`);
  if (dupes.length) {
    parts.push(`${dupes.length === 1 ? '1 book was' : `${dupes.length} books were`} already on your shelf, so I skipped ${dupes.length === 1 ? 'it' : 'them'}. If one is a second copy, just say which.`);
  }
  if (pending.length) parts.push(describePending(pending));
  if (unreadable > 0) parts.push(`I couldn't read ${plural(unreadable, 'other book')}. The spine isn't always enough: a photo of the front or back works better.`);
  if (!found.some((g) => validIsbn(g.isbn)) && (pending.length || addedBare.length)) {
    parts.push('Tip: a photo of the backs of the books, sent in HD, lets me read the barcodes for exact matches.');
  }
  if (!pending.length) parts.push(`See your shelf: ${deps.shelfUrl(user)}`);

  return { state: { ...state, pending, recent_dupes: dupes }, replies: [parts.join('\n\n')] };
}

// Free-form replies ("the second one is X", a voice note) go through the LLM when
// the simple parser doesn't understand them.
async function readReply(text, pending, dupes, deps) {
  const simple = parseConfirmation(text, pending.length);
  if (simple.understood) return simple.actions;
  if (!deps.interpret) return null;
  const r = await deps.interpret(text, pending, dupes);
  if (!r) return null;
  const actions = [];
  for (const it of r.items || []) {
    if (!(it.n >= 1 && it.n <= pending.length)) continue;
    if (it.action === 'add') actions.push({ kind: 'accept', n: it.n });
    if (it.action === 'skip') actions.push({ kind: 'reject', n: it.n });
    if (it.action === 'rename' && it.title) actions.push({ kind: 'correct', n: it.n, text: it.title, author: it.author || '' });
  }
  if (r.rest === 'add') actions.push({ kind: 'accept_rest' });
  if (r.rest === 'skip') actions.push({ kind: 'reject_rest' });
  for (const t of r.second_copies || []) {
    const d = dupes.find((b) => norm(b.title) === norm(t)) || dupes.find((b) => titlesAgree(b.title, t));
    if (d) actions.push({ kind: 'second_copy', book: d });
  }
  return actions.length ? actions : null;
}

export async function handleConfirmation(user, text, deps, state) {
  const pending = state.pending || [];
  const dupes = state.recent_dupes || [];
  const actions = await readReply(text, pending, dupes, deps);
  if (!actions) {
    const again = pending.length ? describePending(pending) : 'Send me a photo of your books, or tell me which of the skipped ones is a second copy.';
    return { state, replies: [`Sorry, I didn't follow. ${again}`] };
  }

  const decided = new Map(); // index -> { add: book } | { skip: true }
  for (const a of actions) {
    if (a.kind === 'reject') decided.set(a.n - 1, { skip: true });
    if (a.kind === 'accept') {
      const p = pending[a.n - 1];
      decided.set(a.n - 1, p.match ? { add: p.match } : { add: { title: p.guess.title, author: p.guess.author, needs_isbn: true } });
    }
  }
  const corrections = actions.filter((a) => a.kind === 'correct');
  if (corrections.length) {
    const looked = await deps.lookup(corrections.map((c) => ({ title: c.text, author: c.author || '' })), user);
    corrections.forEach((c, i) => {
      const r = looked[i]?.found ? tidy(looked[i]) : null;
      // They told us what it is: use the catalogue entry if it agrees, else their words.
      decided.set(c.n - 1, { add: r && titlesAgree(c.text, r.title) ? r : { title: c.text, author: c.author || '', needs_isbn: true } });
    });
  }
  const rest = actions.find((a) => a.kind === 'accept_rest' || a.kind === 'reject_rest');
  if (rest) {
    pending.forEach((p, i) => {
      if (decided.has(i)) return;
      if (rest.kind === 'reject_rest' || !p.match) decided.set(i, { skip: true });
      else decided.set(i, { add: p.match });
    });
  }

  const ordered = [...decided.entries()].sort((a, b) => a[0] - b[0]).map(([, d]) => d);
  const copies = actions.filter((a) => a.kind === 'second_copy').map((a) => a.book);
  const toAdd = [...ordered.filter((d) => d.add).map((d) => d.add), ...copies];
  const skipped = ordered.filter((d) => d.skip).length;
  const { added, failed } = toAdd.length ? await deps.addBooks(user, toAdd) : { added: [], failed: [] };
  const stillPending = pending.filter((_, i) => !decided.has(i));
  const leftover = [...stillPending, ...failed.map((b) => ({ guess: { title: b.title, author: b.author }, match: b }))];

  const parts = [];
  if (added.length) parts.push(`Added ${list(added)}.`);
  if (skipped && !added.length) parts.push(`Skipped ${skipped === 1 ? 'that one' : 'those'}.`);
  if (failed.length) parts.push(`I couldn't save ${list(failed)}. I'll keep ${failed.length === 1 ? 'it' : 'them'} on the list.`);
  if (leftover.length) parts.push(describePending(leftover));
  else parts.push(`All done. Send another photo any time, or see your shelf: ${deps.shelfUrl(user)}`);

  return { state: { ...state, pending: leftover, recent_dupes: dupes.filter((d) => !copies.includes(d)) }, replies: [parts.join('\n\n')] };
}

const WANTS_LINK = /^(link|web|website|site|login|log in|sign in|my shelf|shelf|open shelf)[.!?]*$/i;

const welcome = (user) => [
  `Hi${user.full_name ? ` ${user.full_name.split(' ')[0]}` : ''}, welcome to Shelf! Your number is your account, no app or password needed.`,
  "Send me a photo of your books and I'll add them to your shelf. Spines work; photos of the backs (the ISBN barcodes), sent in HD, work best. Lay out about 6 at a time.",
].join('\n\n');

const HELP = [
  "Hi, I'm Shelf. Send me a photo of your books and I'll add them to your shelf.",
  'Spines work; photos of the backs (the ISBN barcodes), sent in HD, work best. Lay out about 6 at a time.',
].join('\n');

export async function handleMessage({ user, text, images = [], audio = null, isNew = false }, deps) {
  const state = (await deps.loadState(user)) || {};
  // Older versions kept already-owned books on the pending list; they're skipped now.
  if (state.pending) state.pending = state.pending.filter((p) => !p.duplicate);
  let said = String(text || '').trim();
  let heard = '';
  if (audio && deps.transcribe) {
    heard = String(await deps.transcribe(audio) || '').trim();
    said = [said, heard].filter(Boolean).join(' ');
  }

  let out;
  if (isNew && !images.length) out = { state, replies: [welcome(user)] };
  else if (images.length) out = await handlePhoto(user, images, deps, state);
  else if (WANTS_LINK.test(said) && deps.signInLink) {
    out = { state, replies: [`Here's your shelf on the web (the link signs you in, so don't share it): ${await deps.signInLink(user)}`] };
  } else if (said && (state.pending?.length || state.recent_dupes?.length)) out = await handleConfirmation(user, said, deps, state);
  else if (audio && !heard) out = { state, replies: ["Sorry, I couldn't make out that voice note. Try again, or type it."] };
  else out = { state, replies: [HELP] };
  await deps.saveState(user, { ...out.state, updated_at: new Date().toISOString() });
  return { replies: heard ? [`(Heard: "${heard}")\n\n${out.replies[0]}`, ...out.replies.slice(1)] : out.replies };
}
