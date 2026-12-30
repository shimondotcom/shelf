// "Your turn!": Dewey's part of functions/shared/shareFirst.ts. Someone with no books asks for a
// second one from people who aren't friends: he asks for a photo first, keeps what they wanted, and sends it as soon as a book
// of theirs is in, or when they say they have none.
//
//   state.share_first -> { at, last, options }: what to ask for. last: it was the last thing he said
import { askingTitle } from './addBook.js';
import { warm } from './cheer.js';
import { say } from './lang.js';
import { SHARE_FIRST } from '../shared/shareFirst.js';

const HELD_MS = 3 * 24 * 60 * 60 * 1000; // as long as the list of books on a photo
const MOST = 5;
const now = (deps) => (deps.now?.() || new Date()).getTime();
const short = (t) => String(t).split(':')[0].trim();

export const mustShare = (e) => e?.data?.code === SHARE_FIRST;
export const waitingShare = (state, at) => (state.share_first?.at > at - HELD_MS ? state.share_first : null);

const NONE = [
  /^(?:(?:no|sorry|well|but)[\s,.]+)*(?:(?:i|we) (?:have|own) no|(?:i|we)(?:'ve| have) got no|(?:i|we) (?:don'?t|do not) (?:have|own)(?: any)?|no) (?:paper |physical |real )?books?(?: (?:to (?:lend|share)|here|at home|of (?:my|our) own|right now|yet))?[.! ]*$/i,
  /^(?:(?:לא|סליחה)[\s,.]+)?אין(?: (?:לי|לנו))? ספרים(?: (?:להשאיל|להשאלה|בבית|כרגע|משלי|משלנו))?[.! ]*$/,
];
export const saysNoBooks = (text) => NONE.some((re) => re.test(String(text || '').trim().replace(/[’‘]/g, "'")));

// What he keeps, and what he says, when the request can't go out yet.
export const holdRequest = (state, option, at) => ({
  ...state, ...askingTitle(at),
  share_first: { at, last: true, options: [...(waitingShare(state, at)?.options || []).filter((o) => o.book_id !== option.book_id), option].slice(-MOST) },
});
export const yourTurn = (lang, o) => say(lang, "Your turn! Send me one photo of your shelf, and I'll ask {owner} for {title} as soon as your books are in. No books to lend? Text \"no books\" and I'll ask anyway.", { owner: o.owner, title: short(o.title) });

// Sends what was kept. -> { state, line }
export async function sendHeld(user, deps, state) {
  const { lang } = user;
  const lines = [];
  for (const o of waitingShare(state, now(deps))?.options || []) {
    try {
      await deps.requestBorrow(user, o);
      lines.push(say(lang, "✓ Asked {owner} for {title}. They'll say yes or no, and you'll hear back.", { owner: o.owner, title: short(o.title) }));
    } catch (e) {
      console.error('agent held request', e.message);
      lines.push(`${short(o.title)}: ${say(lang, "Sorry, I couldn't send that: {error}", { error: e.message })}`);
    }
  }
  return { state: { ...state, share_first: null }, line: lines.join('\n') };
}

// "No books": their word is enough, and he doesn't ask again.
export async function noBooks(user, deps, state) {
  const { lang } = user;
  await deps.saidNoBooks?.(user);
  const sent = await sendHeld(user, deps, { ...state, lend_ask: null });
  return sent.line ? { kind: 'borrow_request', state: sent.state, replies: [warm(lang, sent.line, 'asked')] }
    : { kind: 'no_books', state: sent.state, replies: [say(lang, 'No problem!')] };
}
