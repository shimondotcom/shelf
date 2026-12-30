// Someone pressed send on the link a lender gave them for a book they have
// (functions/shared/loanLinks.ts). Often it's their first message to Dewey.
import { watchUrl } from '../shared/video.js';
import { emailKit } from '../shared/emailLanguage.js';
import { askForPhoto, askingTitle } from './addBook.js';
import { waitlisted } from './invite.js';
import { say } from './lang.js';
import { firstName } from './reading.js';

const short = (t) => { const s = String(t || '').split(':')[0].trim(); return s.length > 60 ? `${s.slice(0, 59)}…` : s; };

export async function confirmLoan(user, code, deps, state, { isNew = false } = {}) {
  const { lang } = user;
  const r = await deps.claimLoan(user, code);
  const vars = { name: r.name || '', title: short(r.title) };
  const hello = isNew ? say(lang, "Hi{name}, I'm Dewey 🤓, your Shelf librarian.", { name: firstName(user) }) : '';
  const only = (text) => ({ state, replies: [[hello, text].filter(Boolean).join(' ')] });
  if (r.kind === 'invalid' || r.kind === 'used') return only(say(lang, "That link doesn't work anymore. Ask whoever lent you the book for a new one."));
  if (r.kind === 'self') return only(say(lang, "That's the link for whoever you lent {title} to. Send it to them, and they confirm it by pressing send.", vars));
  if (r.kind === 'other_number') return only(say(lang, 'That link is for another phone number. If the book is with you, ask {name} to lend it to this number instead.', vars));
  if (r.kind === 'back') return only(say(lang, '{title} is already back with {name}, so there\'s nothing to confirm.', vars));

  const date = r.due && emailKit(lang).formatDate(String(r.due).slice(0, 10), { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const have = date
    ? say(lang, "You have {title} from {name}, due back {date}. I'll remind you before then.", { ...vars, date })
    : say(lang, 'You have {title} from {name}.', vars);
  if (r.already) return only(have);

  let next = { ...state, reading: null, offer: null, browse: null, last_join: r.undo || state.last_join };
  const waiting = !!(await deps.stillWaiting?.(user));
  const empty = !waiting && !!deps.existingBooks && !(await deps.existingBooks(user)).length;
  if (waiting) next = { ...next, waitlisted: true };
  if (empty) next = { ...next, ...askingTitle() };
  return {
    state: next,
    replies: [[
      [hello, `✓ ${have}`].filter(Boolean).join(' '),
      r.connected && say(lang, 'You and {name} are now connected, so you can see each other\'s books. Reply "undo" if that\'s a mistake.', vars),
      isNew && !waiting && say(lang, "▶️ Here's how it works. Watch our 1-minute video: {url}", { url: watchUrl(lang) }),
      waiting && waitlisted(lang),
      empty && askForPhoto(lang),
    ].filter(Boolean).join('\n\n')],
  };
}
