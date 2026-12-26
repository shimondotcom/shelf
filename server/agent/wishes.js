// "Tell me when someone adds Dune": books people are waiting to see on a friend's shelf.
// functions/sendWishAlerts.ts looks once a day and tells them (book_wishes in the database).
//
// deps: wishes(user) -> [{ id, title, author }], addWish(user, { title, author }), dropWish(id)
import { say } from './lang.js';
import { handleFind } from './find.js';
import { byTitle } from './tasks.js';

export const WISHES = ['wish', 'my_wishes', 'forget_wish'];

export const wishOffer = ({ title, author = '' }) => ({ kind: 'wish', options: [{ title, author }] });
export const saved = (lang, title) => say(lang, "✓ I'll tell you when someone you know has {title}.", { title });

export async function handleWish(user, { intent, title = '', author = '' }, deps, state) {
  const { lang } = user;
  const only = (text, next = state) => ({ kind: intent, state: next, replies: [text] });
  if (intent === 'wish') {
    if (!title) return only(say(lang, 'Which book? Tell me its title.'), { ...state, awaiting_title: true });
    // Someone may have it already.
    const found = await handleFind(user, { title, author }, deps, state);
    if (!['find_none', 'find_far'].includes(found.kind)) return found;
    await deps.addWish(user, { title, author });
    // A friend in another city has it, which is as good as nobody, but worth saying.
    if (found.kind === 'find_far') return only(`${found.far} ${say(lang, "✓ I'll tell you when someone closer has it.")}`, { ...state, offer: null });
    return only(saved(lang, title), { ...state, offer: null });
  }
  const mine = await deps.wishes(user);
  if (!mine.length) return only(say(lang, "You haven't asked me to look out for any books."));
  const hits = intent === 'forget_wish' && title ? byTitle(title, mine) : [];
  if (hits.length) {
    for (const w of hits) await deps.dropWish(w.id);
    return only(say(lang, "OK, I'm not looking out for {title} anymore.", { title: hits[0].title }));
  }
  return only([say(lang, "I'm looking out for:"), ...mine.slice(0, 20).map((w) => `• ${w.title}`)].join('\n'));
}
