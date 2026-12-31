// People text the way they talk: "The closest available to me??", then "From my friends". Each
// message arrives as its own request, so without this they'd be answered side by side, out of
// order, and the second without knowing about the first.
//
// Each message takes a turn (a row in dewey_turns, by Twilio's id) and waits for the ones before
// it. When another one came in while he was still thinking, and he has only talked (JOINS), he
// drops that answer and answers both as one message. The row goes as soon as he has answered.
import { createEntities } from '../../lib/entities.js';
import { admin } from '../client.js';
import { readJoinCode } from '../shared/invites.js';
import { readLoanCode } from '../shared/loanLinks.js';
import { readCommand } from './invite.js';
import { askedFor } from './find.js';
import { readLanguage } from './language.js';

const db = createEntities(admin);

// Answers that changed nothing yet, so they can be thrown away.
export const JOINS = ['chat', 'chat_find', 'recommend', 'recommend_none', 'recommend_beyond', 'popular', 'price', 'nearby', 'readers', 'explain', 'complaint', 'new_subject', 'unread_book', 'unclear'];

const EVERY = 500;
const LONGEST = 60_000; // then he answers anyway
const LONGEST_PHOTO = 200_000; // photos of several shelves make one list, so they wait for each other
const STALE = 290_000; // left behind by a request that died
const MOST_LINES = 4;

// Ordinary words, typed: not a photo, a button, a swipe, a number, a command or a title he can look up as it is.
export function joinable({ text = '', media = [], audio = [], payload = '', replyTo = '', location = null }) {
  const t = text.trim();
  return !media.length && !audio.length && !payload && !replyTo && !location && t.length <= 500 && t.split(/\s+/).length >= 2
    && !readJoinCode(t) && !readLoanCode(t) && !readCommand(t, {}) && !askedFor(t) && !readLanguage(t, {}, {});
}

// -> { text, next(kind), done() }. If the table can't be used, he just answers.
export async function takeTurn(user, inbound, { entities = db, wait = (ms) => new Promise((r) => { setTimeout(r, ms); }), now = Date.now } = {}) {
  const alone = { text: inbound.text, next: async () => false, done: async () => {} };
  if (!inbound.sid) return alone;
  const turns = entities.DeweyTurn;
  const user_email = user.email.toLowerCase();
  const joins = joinable(inbound);
  const line = async () => (await turns.filter({ user_email }, 'created_date', 50));
  try {
    await turns.create({ id: inbound.sid, user_email, text: joins ? inbound.text.trim() : null });
  } catch (e) {
    console.error('agent turn', e.message);
    return alone;
  }
  const done = () => turns.delete(inbound.sid).catch((e) => console.error('agent turn', e.message));
  try {
    const since = now();
    let mine;
    for (;;) {
      const rows = await line();
      mine = rows.findIndex((r) => r.id === inbound.sid);
      const fresh = rows.slice(0, Math.max(mine, 0)).filter((r) => now() - Date.parse(r.created_date) < STALE);
      await Promise.all(rows.slice(0, Math.max(mine, 0)).filter((r) => !fresh.includes(r)).map((r) => turns.delete(r.id)));
      mine = rows[mine];
      if (!fresh.length || now() - since > (inbound.media?.length ? LONGEST_PHOTO : LONGEST)) break;
      await wait(EVERY);
    }
    const text = joins && mine?.text ? mine.text : inbound.text; // with what they wrote just before
    return {
      text,
      done,
      // Whether the message after this one will answer this one too.
      next: async (kind) => {
        if (!joins || !JOINS.includes(kind) || text.split('\n').length >= MOST_LINES) return false;
        try {
          const rows = await line();
          const after = rows[rows.findIndex((r) => r.id === inbound.sid) + 1];
          if (!after?.text || after.id === inbound.sid) return false;
          await turns.update(after.id, { text: `${text}\n${after.text}` });
          return true;
        } catch (e) {
          console.error('agent turn', e.message);
          return false;
        }
      },
    };
  } catch (e) {
    console.error('agent turn', e.message);
    return { ...alone, done };
  }
}
