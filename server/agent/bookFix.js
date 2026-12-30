// Putting a shelf right after Dewey got it wrong: books he missed in a list they sent, and a book
// that isn't theirs. Someone looks at it by hand and writes the message; sendBookFix sends it once,
// and nothing changes before they answer.
//
//   users.extra.book_fix -> { due, text, checked, add: [{ title, author }], remove: { id, title, author }, then }: to send
//   state.book_fix       -> { until, last, asked, add, remove, then }: sent, and what still waits for an
//                           answer. last: nothing was said since, so a plain yes or no is about it
//
// {link} in `text` becomes the link that signs them in to their shelf.
// `then` is what else he asks in that message; he asks it again after a plain yes.
import { findOnShelf, justAdded, norm, pickMatch, sameAuthor } from './conversation.js';
import { warm } from './cheer.js';
import { say } from './lang.js';
import { NO, YES } from './tasks.js';

const HOUR = 3600000;
const WAITS = 3 * 24 * HOUR;
const VOLUME = /\b(?:volumes?|vol\.?|part|book)\s*\d+$/i;

export const askFix = ({ text, add = [], remove = null, then = '' }, now) => ({ until: now + WAITS, last: true, asked: text, add, remove, then });
export const waitingFix = (state, now) => (state.book_fix?.until > now ? state.book_fix : null);

const short = (t) => String(t).split(':')[0].trim();
const named = (b) => (b.author ? `${short(b.title)} (${b.author})` : short(b.title));

const SCHEMA = {
  type: 'object',
  properties: {
    about: { type: 'boolean' },
    add: { type: 'array', items: { type: 'number' } },
    leave_out: { type: 'array', items: { type: 'number' } },
    take_off: { type: 'string', enum: ['yes', 'no', 'unsaid'] },
    books: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, author: { type: 'string' } }, required: ['title', 'author'] } },
  },
  required: ['about', 'add', 'leave_out', 'take_off', 'books'],
};
export async function interpretFix(text, { asked, add, remove }, { llm }) {
  return llm({ response_json_schema: SCHEMA, prompt: `Dewey, a librarian bot, wrote to someone about the books on their shelf:
"""${asked}"""

Books he offered to add:
${add.map((b, i) => `${i + 1}. ${b.title}${b.author ? `, ${b.author}` : ''}`).join('\n') || '(none)'}
Book he offered to take off: ${remove ? `${remove.title}, ${remove.author}` : '(none)'}

Their message (typed or transcribed from a voice note, any language):
"""${text}"""

- about: true when it answers what Dewey wrote. False for a question, a request, thanks alone, or another subject; everything else is then empty and "unsaid".
- add: the numbers of the offered books they want added. A yes to the whole message means all of them, also when they answer the other questions in it too. A message that only answers another question in it says nothing about these.
- leave_out: the numbers they do not want, or that they say are really another book.
- take_off: "yes" or "no" only when they answer that, and a yes to the whole message is "yes" here too.
- books: other books they say they have, such as the answer to a question about which one, or a corrected title. title and author as they wrote them; take the author from Dewey's question when it names one, else "". For volumes of a set, one entry each, with the title ending in "Volume 1", "Volume 2" and so on. A yes to a question about certain volumes means all of those. Never a book on the numbered list, and never one they do not have.` });
}

// What they answered, or null when it's about something else.
export async function readFix(said, fix, deps) {
  const open = !!fix.add.length || !!fix.remove;
  if (!fix.last && (YES.test(said) || NO.test(said))) return null;
  if (open && YES.test(said)) return { add: fix.add, left: [], off: true, books: [] };
  if (NO.test(said)) return { add: [], left: fix.add, off: fix.remove ? false : null, books: [], no: true };
  const r = await deps.readFix?.(said, fix).catch((e) => { console.error('agent fix', e.message); return null; });
  if (!r?.about) return null;
  const at = (ns) => fix.add.filter((_, i) => ns.includes(i + 1));
  const left = at(r.leave_out);
  return { add: at(r.add).filter((b) => !left.includes(b)), left, off: { yes: true, no: false }[r.take_off] ?? null, books: r.books.filter((b) => b.title?.trim()).slice(0, 15).map((b) => ({ ...b, title: b.title.replace(/\s*[:,(–-]+\s*(?=(?:volume|vol\.?|part|book)\s*\d+\)?$)/i, ' ').replace(/\)$/, '') })) };
}

// Asked again for whatever they haven't answered.
export function stillFix(lang, { add, remove }) {
  return [
    add.length && say(lang, 'Shall I still add {titles}?', { titles: add.map((b) => short(b.title)).join(', ') }),
    remove && say(lang, 'Shall I still take {title} off your shelf?', { title: named(remove) }),
  ].filter(Boolean).join(' ');
}

export async function answerFix(user, answer, fix, deps, state, now) {
  const { lang } = user;
  const existing = await deps.existingBooks(user);
  const parts = [];
  // As they wrote it: a catalogue's guess is what went wrong before. A photo fills in the rest.
  const typed = (b) => ({ title: b.title.trim().slice(0, 200), author: String(b.author || '').trim().slice(0, 200), needs_isbn: true, added_via: 'agent_text' });
  const found = answer.books.length ? await deps.lookup(answer.books, user) : [];
  const more = answer.books.map((b, i) => {
    const hit = !VOLUME.test(b.title) && b.author ? pickMatch(b, found[i]) : null;
    return hit && !hit.doubtful && sameAuthor(b.author, hit.author) ? { ...hit, added_via: 'agent_text' } : typed(b);
  });
  const have = [];
  const wanted = [];
  for (const b of [...answer.add.map(typed), ...more]) {
    const same = (list) => (VOLUME.test(b.title) ? list.find((e) => norm(e.title) === norm(b.title)) : findOnShelf(b, list));
    if (same(existing)) have.push(b);
    else if (!same(wanted)) wanted.push(b);
  }
  const { added, failed } = wanted.length ? await deps.addBooks(user, wanted) : { added: [], failed: [] };
  let off = null;
  if (answer.off && fix.remove && existing.some((b) => b.id === fix.remove.id)) {
    try { await deps.doTask(user, 'remove', { book: { id: fix.remove.id, title: fix.remove.title } }); off = true; } catch (e) { console.error('agent fix remove', e.message); off = false; }
  }
  if (added.length) parts.push(warm(lang, say(lang, '✓ Added {titles}.', { titles: added.map((b) => short(b.title)).join(', ') }), added.length > 1 ? 'added_many' : 'added', added[0].title));
  for (const b of have) parts.push(say(lang, '{title} is already on your shelf.', { title: short(b.title) }));
  if (off) parts.push(say(lang, '✓ {title} is off your shelf.', { title: named(fix.remove) }));
  if (failed.length || off === false) parts.push(say(lang, "Sorry, that didn't work. Try again in a minute."));
  if (!parts.length) parts.push(say(lang, 'No problem!'));

  const same = (a) => (b) => b.title === a.title;
  const rest = {
    ...fix,
    add: fix.add.filter((b) => !answer.left.includes(b) && (!answer.add.includes(b) || failed.some(same(b)))),
    remove: answer.off === null || off === false ? fix.remove : null,
    then: answer.no || answer.books.length ? '' : fix.then,
  };
  const open = rest.add.length || rest.remove;
  const ask = open ? stillFix(lang, rest) : rest.then;
  const next = open ? rest : rest.then ? { ...rest, asked: rest.then, then: '' } : null;
  if (next) next.last = true;
  const reply = ask ? `${parts.join('\n')}\n\n${ask}` : parts.join('\n');
  return { kind: 'book_fix', state: { ...state, book_fix: next, last_added: justAdded(added, deps), lend_ask: { until: now + HOUR } }, replies: [reply], added: added.length };
}

// After photos, which may have had the missing books on them: what is still open, once.
export async function afterPhoto(user, out, deps, now) {
  const fix = waitingFix(out.state, now);
  if (!fix || fix.again || (!fix.add.length && !fix.remove) || out.state.pending?.length || out.state.shelf) return out;
  const existing = await deps.existingBooks(user);
  const rest = { ...fix, again: true, last: true, add: fix.add.filter((b) => !findOnShelf(b, existing)), remove: existing.some((b) => b.id === fix.remove?.id) ? fix.remove : null };
  const ask = stillFix(user.lang, rest);
  return { ...out, state: { ...out.state, book_fix: rest }, ...(ask && { ask }) };
}
