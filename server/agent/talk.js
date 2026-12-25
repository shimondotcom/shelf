// The last hour of a conversation, so he can follow "and tomorrow?", "and?" and "so can you
// answer me?". Kept in state.talk: { q, a, kind, at }.
//
// The model sees q, their own words, and a, his, only for small talk and books from the web.
// His other replies can have people's names and books in them, so they are only described
// (OUTCOME), and messages about loans, friends and their own shelf aren't kept here at all.
import { scrub } from './learn.js';

const HOUR = 3600000;
const TURNS = 6;

const OUTCOME = {
  recommend: 'suggested books their friends can lend',
  recommend_none: 'found no book that fits, and left it at that',
  explain: 'explained how Shelf works',
  complaint: 'said sorry and asked what they had expected',
  expected: 'only thanked them for the feedback, so what they asked for is still open',
  unclear: "didn't understand",
};

export const talkSoFar = (state, now = Date.now()) => (state.talk || []).filter((t) => now - t.at < HOUR);

export const addTurn = (state, { q, a = '', kind = 'chat' }, now = Date.now()) => ({
  ...state, talk: [...talkSoFar(state, now), { q: scrub(q).slice(0, 300), a: a.slice(0, 600), kind, at: now }].slice(-TURNS),
});

// After each message: what he could only describe. Small talk has added itself (chat.js).
export const noteTurn = (state, q, kind, now) => (OUTCOME[kind] && q ? addTurn(state, { q, kind }, now) : state);

export const transcript = (talk, him = 'You') => talk.map((t) => `Them: ${t.q}\n${him}: ${t.a || `(${OUTCOME[t.kind] || 'answered'})`}`).join('\n');

// The message they swiped on, as { q } (what they had asked) and, for small talk, { a }.
export async function readQuote(quote, user, state, deps) {
  if (!quote?.text) return null;
  const text = quote.text.trim();
  if (quote.mine) return { q: scrub(text).slice(0, 300) };
  const turn = (state.talk || []).findLast((t) => t.a && (t.a.startsWith(text.slice(0, 80)) || text.startsWith(t.a.slice(0, 80))));
  if (turn) return { q: turn.q, a: turn.a };
  const q = deps.askedBefore ? await deps.askedBefore(user, text).catch((e) => { console.error('agent quote', e.message); return ''; }) : '';
  return q ? { q: q.slice(0, 300) } : null;
}
