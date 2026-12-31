// What Dewey remembers of someone: every chat they've had with him, for good, from dewey_events.
// It goes to the model with their own words, and his only for small talk and books from the web
// (talk.js). What he said about people's books and loans is never in it, and messages about
// loans, friends and groups aren't used. The Privacy page describes this, so change them together.
//
// "Forget our chats" deletes all of it, after a yes.
//
// deps: history(user) -> dewey_events rows, newest first; forgetChats(user)
import { say } from './lang.js';
import { SHOWN, talkSoFar } from './talk.js';
import { NO, YES } from './tasks.js';

export const REMEMBERED = ['chat', 'chat_find', 'recommend', 'recommend_none', 'recommend_beyond', 'popular', 'price', 'explain', 'reading', 'finished', 'wish',
  'find_none', 'find_free', 'find_lent', 'own'];
const LATEST = 30;
const RELATED = 15;

// "octopuses" and "octopus" should meet, in any language, without a word list.
const stems = (text) => new Set((String(text || '').toLowerCase().normalize('NFKC').match(/\p{Script=Han}{2}|[^\P{L}\p{Script=Han}]{4,}/gu) || []).map((w) => w.slice(0, 6)));
const shown = (r) => (SHOWN.includes(r.kind) ? r.reply || '' : '');

// The latest, and any older ones about the same thing: rare words in common count most.
export function choose(rows, message) {
  const asked = [...stems(message)];
  const older = rows.slice(LATEST).map((r) => ({ r, has: stems(`${r.said} ${shown(r)}`) }));
  const weight = Object.fromEntries(asked.map((w) => [w, 1 / (1 + older.filter((o) => o.has.has(w)).length)]));
  const related = older.map((o) => ({ ...o, score: asked.reduce((n, w) => n + (o.has.has(w) ? weight[w] : 0), 0) }))
    .filter((o) => o.score > 0).sort((a, b) => b.score - a.score).slice(0, RELATED).map((o) => o.r);
  return [...rows.slice(0, LATEST), ...related].sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)));
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);

// A few lines for a prompt, or ''. What was said in the last day is there already (talk.js).
export async function recall(user, message, deps, state, now = new Date()) {
  if (!deps.history) return '';
  const rows = await deps.history(user).catch((e) => { console.error('agent memory', e.message); return []; });
  const recent = new Set(talkSoFar(state, now.getTime()).map((t) => t.q));
  return choose(rows.filter((r) => r.said && REMEMBERED.includes(r.kind) && !recent.has(r.said.slice(0, 300))), message)
    .map((r) => `[${String(r.created_date).slice(0, 10)}] Them: ${cut(r.said, 200)}${shown(r) ? ` | Dewey: ${cut(shown(r), 250)}` : ''}`).join('\n');
}

export const MEMORY_RULES = `Use it as a good librarian who knows a regular would: when they refer back to it, or when it plainly helps, and briefly. Never open with it or suggest going back to it. Never bring up health, family, money or anything else private before they do. Never put anything personal from it in a web search.`;

export const askForget = (lang, state) => ({
  kind: 'forget', state: { ...state, offer: null, forget: true },
  replies: [say(lang, "Want me to forget all our chats? I can't undo that. Your books, loans and reading pages stay.")],
});

// Only a plain yes, right after he asked. Null for anything else, which is just the next message.
export const readForget = (text) => (YES.test(text) ? 'yes' : NO.test(text) ? 'no' : null);

export async function answerForget(user, answer, deps, state) {
  if (answer === 'no') return { kind: 'offer_no', state, replies: ['👍'] };
  await deps.forgetChats(user);
  return { kind: 'forgot', state: { ...state, talk: [] }, replies: [say(user.lang, "✓ Done, I've forgotten all our chats.")] };
}
