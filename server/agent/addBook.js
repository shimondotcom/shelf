// A book for their shelf, by its title: "Dune", after "Got books you'd lend?", or "add Dune to
// my shelf" any time. This is for people who type a title by themselves: Dewey never suggests it,
// he always asks for a photo (Shimon, 29 December 2026).
//
//   state.lend_ask -> { until }: he asked, so a title on its own is a book of theirs
//   state.list_tip -> when he last said, to someone who typed a list, that a photo is easiest
//   state.more_tip -> once the first is in, he says a photo adds many at once
import { cleanAuthor, compose, findOnShelf, justAdded, norm, pickMatch, shelfCount, tidy } from './conversation.js';
import { handleFind } from './find.js';
import { warm } from './cheer.js';
import { say } from './lang.js';

const HOUR = 3600000;
const WEEK = 7 * 24 * HOUR; // as long as the link to the books
const MOST = 15; // at a time, so his questions fit in one message; he says so when there are more

export const LEND_ASK = "Got books you'd lend? Send me one photo of a few of them.";
export const askForPhoto = (lang) => say(lang, LEND_ASK);
// Asked once, in the answer to someone with no books who has just asked for one (Shimon,
// December 2026). It's only a question; before a second book it's more than that (shareFirst.js).
export const askWhileWaiting = (lang, group) => (group
  ? say(lang, "While you wait, got any books you'd lend the group? Send me one photo of a few of them.")
  : say(lang, "While you wait, got any books you'd lend? Send me one photo of a few of them."));
export const askingTitle = (now = Date.now()) => ({ lend_ask: { until: now + WEEK }, more_tip: true });
// Answers that leave his question open. After a book they may send the next title.
const OPEN = ['explain', 'chat', 'thanks', 'hello', 'area', 'language', 'help'];
export const stillAsking = (ask, kind, now) => (OPEN.includes(kind) ? ask : ['add_book', 'confirm'].includes(kind) ? { until: now + HOUR } : null);

// Typing works, but titles alone are easy to mix up; a photo shows which book it really is (Shimon,
// December 2026). At most once a week, in the answer he gives anyway.
export const saidListTip = (deps) => ({ list_tip: (deps.now?.() || new Date()).getTime(), more_tip: false });
export const listTip = (lang) => say(lang, 'Next time, a photo of the books is easiest: then I can check each one.');

const short = (t) => String(t).split(':')[0].trim();

export const readTitle = (text) => {
  const said = String(text || '').trim().replace(/[.!]+$/, '').replace(/^["“'‘״]+|["”'’״]+$/g, '').trim();
  const by = said.match(/^(.+?)\s+(?:by|מאת)\s+(.+)$/i);
  return by ? { title: by[1].trim(), author: by[2].trim() } : { title: said, author: '' };
};

// Only their title to go by: several books with it by different people means asking which.
function unclear(asked, match, found) {
  if (match.doubtful) return true;
  const same = (t) => norm(t) === norm(asked.title);
  if (!same(match.title)) return true;
  if (asked.author) return false;
  const writer = (b) => cleanAuthor(tidy(b).author).toLowerCase().split(' ').pop();
  return [found, ...(found.matches || [])].some((b) => b.title && same(tidy(b).title) && writer(b) && match.author && writer(b) !== writer(match));
}

// books: [{ title, author }]. alone: only a title, so it could also be one they'd like to borrow.
export async function handleAdd(user, books, deps, state, { alone = false } = {}) {
  const { lang } = user;
  const all = books.filter((b) => b.title?.trim());
  const asked = all.slice(0, MOST).map((b) => ({ title: b.title.trim().slice(0, 200), author: String(b.author || '').trim().slice(0, 200) }));
  const [existing, theirs] = await Promise.all([
    deps.existingBooks ? deps.existingBooks(user) : [],
    alone && asked.length === 1 && deps.findBooks ? handleFind(user, asked[0], { findBooks: deps.findBooks }, state).catch((e) => { console.error('agent add', e.message); return null; }) : null,
  ]);
  // A friend has it, so they may have picked it from the list to borrow.
  if (['find_free', 'find_lent'].includes(theirs?.kind) && !findOnShelf(asked[0], existing)) {
    return { ...theirs, replies: [`${theirs.replies[0]}\n\n${say(lang, 'If you have your own copy to lend, send me a photo of it.')}`] };
  }
  const found = await deps.lookup(asked, user);
  const sure = [];
  const pending = [];
  const dupes = [];
  asked.forEach((b, i) => {
    const hit = pickMatch(b, found[i]);
    const match = hit && { ...hit, added_via: 'agent_text' };
    const mine = findOnShelf(b, existing) || (match && findOnShelf(match, existing));
    if (mine) dupes.push(mine);
    else if (match && !unclear(b, match, found[i])) {
      if (!findOnShelf(match, sure)) sure.push(match);
    } else pending.push({ guess: b, match, typed: true }); // typed: a yes adds it even when no catalogue has it
  });
  if (deps.coverFor) await Promise.all(sure.filter((b) => !b.cover_image).map(async (b) => { b.cover_image = await deps.coverFor(user, b, null) || undefined; }));
  const { added, failed } = sure.length ? await deps.addBooks(user, sure) : { added: [], failed: [] };

  const tip = asked.length > 1 && !((deps.now?.() || new Date()).getTime() - state.list_tip < WEEK);
  const parts = [];
  if (added.length) parts.push(warm(lang, say(lang, '✓ Added {titles}.', { titles: added.map((b) => short(b.title)).join(', ') }), added.length > 1 ? 'added_many' : 'added', added[0].title));
  for (const b of dupes) parts.push(say(lang, '{title} is already on your shelf.', { title: short(b.title) }));
  if (failed.length) parts.push(say(lang, "Sorry, that didn't work. Try again in a minute."));
  if (all.length > MOST) parts.push(say(lang, 'I can take {count} titles at a time. For the rest, from {title} on, send me a photo of the books.', { count: MOST, title: short(all[MOST].title) }));
  const owned = existing.length + added.length;
  if (added.length && !pending.length) parts[0] += ` ${shelfCount(lang, owned)}`;
  if (tip && pending.length) parts.push(listTip(lang));
  return { kind: 'add_book', list_tip: tip && !pending.length, photo_tip: tip && !!pending.length, state: { ...state, ...(tip && pending.length && saidListTip(deps)), pending, recent_dupes: [], last_added: justAdded(added, deps) }, replies: compose([parts.join('\n')], pending, lang), added: added.length, owned };
}
