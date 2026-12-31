// The last day of a conversation, so he can follow "and tomorrow?", "and?" and "so can you
// answer me?". Kept in state.talk: { q, a, kind, at }.
//
// The model sees q, their own words, and a, his, only for small talk and books from the web.
// His other replies can have people's names and books in them, so they are only described
// (OUTCOME), and messages about loans and their own shelf aren't kept here at all.
import { scrub } from './learn.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const TURNS = 15;

// After this long, a message starts a new conversation: a "good morning" isn't about last
// night's octopuses. What was said is still known, for when they refer back to it.
const BREAK = 2 * HOUR;
export const longBreak = (since, now = Date.now()) => !!since && now - new Date(since).getTime() >= BREAK;

const OUTCOME = {
  recommend: 'suggested books their friends can lend',
  books: 'listed some of the books they can borrow',
  nearby: 'told them which friends have books near them',
  recommend_none: 'found no book that fits, and left it at that',
  find_free: 'said which of their friends has a book like that, and offered to ask for it',
  find_lent: 'said a friend has that book, but it is lent out',
  find_none: "didn't find that book among their friends' books",
  popular: 'told them which books are borrowed most on Shelf',
  price: 'told them roughly what the book costs second-hand',
  explain: 'explained how Shelf works',
  invite: 'gave them an invitation message to forward to friends',
  invite_group: 'gave them an invitation message for one of their groups',
  complaint: 'said sorry and asked what they had expected',
  expected: 'only thanked them for the feedback, so what they asked for is still open',
  unclear: "didn't understand",
};

export const talkSoFar = (state, now = Date.now()) => (state.talk || []).filter((t) => now - t.at < DAY);

export const addTurn = (state, { q, a = '', kind = 'chat' }, now = Date.now()) => ({
  ...state, talk: [...talkSoFar(state, now), { q: scrub(q).slice(0, 300), a: a.slice(0, 600), kind, at: now }].slice(-TURNS),
});

// After each message: what he could only describe. Small talk and books from the web
// have added themselves (chat.js, recommend.js).
export const noteTurn = (state, q, kind, now) => (OUTCOME[kind] && q && !(state.talk?.at(-1)?.a && state.talk.at(-1).q === scrub(q).slice(0, 300)) ? addTurn(state, { q, kind }, now) : state);

// Long breaks are marked, so "and tomorrow?" isn't taken to follow what was said this morning.
export function transcript(talk, him = 'You', now = Date.now()) {
  const pause = (from, to) => { const h = Math.round((to - from) / HOUR); return to - from < HOUR ? '' : `(${h} ${h === 1 ? 'hour' : 'hours'} later)`; };
  return talk.flatMap((t, i) => [
    i && pause(talk[i - 1].at, t.at),
    `Them: ${t.q}\n${him}: ${t.a || `(${OUTCOME[t.kind] || 'answered'})`}`,
    i === talk.length - 1 && pause(t.at, now),
  ]).filter(Boolean).join('\n');
}

// What he said himself may be shown again only when it was small talk or books from the web.
export const SHOWN = ['chat', 'recommend_beyond'];

// The message they swiped on, as { q } (what they had asked) and, for small talk, { a }.
export async function readQuote(quote, user, state, deps) {
  if (!quote?.text) return null;
  const text = quote.text.trim();
  if (quote.mine) return { q: scrub(text).slice(0, 300) };
  const turn = (state.talk || []).findLast((t) => t.a && (t.a.startsWith(text.slice(0, 80)) || text.startsWith(t.a.slice(0, 80))));
  if (turn) return { q: turn.q, a: turn.a };
  const before = deps.askedBefore ? await deps.askedBefore(user, text).catch((e) => { console.error('agent quote', e.message); return null; }) : null;
  if (!before) return null;
  return { q: before.said.slice(0, 300), ...(SHOWN.includes(before.kind) && { a: text.slice(0, 600) }) };
}
