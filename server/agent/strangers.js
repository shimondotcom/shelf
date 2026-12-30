// People who don't know anyone on Shelf, and sharing with readers nearby (functions/shared/nearby.ts;
// Shimon, 30 December 2026: "it might as well just be open, just like listing your house on Airbnb").
// Anyone can borrow from readers around them who chose to share. Dewey shares someone's own books
// only after they say yes, and never says who lives where: owners are initials until they say yes.
//
// state.knows_nobody: they said so, so he doesn't bring up inviting friends by himself (inviteNudge)
// state.near_ask:     he asked whether to share their books nearby, and only the next message answers
// state.near_asked:   he did once, so he doesn't bring it up by himself again
//
// deps:
//   nearbyState(user)      -> { share: true | false | null, area }
//   shareNearby(user, on)  -> { share, area } | { needs_area: true }
//   availableBooks(user)   -> what they can borrow, `source: 'nearby'` from readers nearby
//   myPlace(user)          -> { lat, lng } of their neighborhood or town, or null
import { metersBetween } from '../../src/lib/bookcases.js';
import { say, sayN } from './lang.js';
import { NO, YES } from './tasks.js';

const AROUND = 20000; // metres
const NEW_FOR = 30 * 24 * 60 * 60 * 1000;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// Only the plain ones: the model reads the rest ("find_readers" in interpret.js).
export const KNOWS_NOBODY = /\bi (?:really )?(?:don['’]?t|do not) (?:really |actually )?know (?:anyone|anybody|any ?one|any people)(?=\s*(?:[.,!?]|$|here|there|in\b|around|near|yet|on\b|who\b|that\b|using))|(?:^|\s)(?:אני )?(?:עוד )?לא מכירה? (?:כאן |פה )?(?:אף אחד|אף אחת|אנשים)(?=[\s.,!?]|$)/iu;

const cleared = (state) => ({ ...state, offer: null, browse: null, naming_group: false });
const offer = (lang) => say(lang, "Want to share your own books with readers near you? They'd see your initials, your neighborhood or town and your books, never your name or address, and you say yes or no each time someone asks. Reply yes or no.");
const asking = (state) => ({ ...state, near_asked: true, near_ask: true });
const askWhere = (lang, state, then, before = '') => ({
  kind: 'area_ask', state: { ...state, area_ask: { then } },
  replies: [[before, say(lang, 'What neighborhood or town are you in? Just the area, no street needed.')].filter(Boolean).join(' ')],
});

// Something to read until they know someone here.
async function bookcases(user, deps) {
  const { lang } = user;
  const url = `${APP_URL}/bookcases`;
  try {
    const place = await deps.myPlace(user);
    const all = place && await deps.street?.all();
    const count = (all || []).filter((b) => metersBetween(place, b) <= AROUND).length;
    if (count) return sayN(lang, count, "There's also {count} street bookcase near you, where anyone can take a book: {url}", 'There are also {count} street bookcases near you, where anyone can take a book: {url}', { url });
  } catch (e) {
    console.error('agent bookcases nearby', e.message);
  }
  return say(lang, 'There are also street bookcases, where anyone can take a book: {url}', { url });
}

// What's around someone who has no friends here yet. nobody: they said they know nobody.
export async function readersNearby(user, deps, before, { nobody = false } = {}) {
  const { lang } = user;
  const state = { ...cleared(before), ...(nobody && { knows_nobody: true }) };
  const { share, area } = await deps.nearbyState(user);
  if (!area) return askWhere(lang, state, 'readers', say(lang, "You don't need to know anyone: on Shelf you can borrow from readers near you."));
  const { books } = await deps.availableBooks(user, {});
  const around = books.filter((b) => b.source === 'nearby').length;
  const found = around
    ? sayN(lang, around, '📍 Readers near you are lending {count} book. Text "books" to see it.', '📍 Readers near you are lending {count} books. Text "books" to see them.')
    : [say(lang, 'Nobody near {area} is lending to readers nearby yet.', { area }), await bookcases(user, deps)].join(' ');
  return { kind: 'readers', state: share ? state : asking(state), replies: [[found, share ? '' : offer(lang)].filter(Boolean).join('\n\n')] };
}

// "Share nearby", "stop sharing nearby". sure: in those words, or a yes to his question.
export async function changeNearby(user, on, deps, before, { sure = true } = {}) {
  const { lang } = user;
  const state = cleared(before);
  const only = (text, next = state) => ({ kind: 'share_nearby', state: next, replies: [text] });
  if (on && !sure) return only(offer(lang), asking(state));
  const r = await deps.shareNearby(user, on);
  if (r.needs_area) return askWhere(lang, state, 'share');
  return only(on
    ? say(lang, '✓ Readers near you can now see your books and ask for them. They see your initials and {area}. Text "stop sharing nearby" to end it.', { area: r.area })
    : say(lang, '✓ Readers near you no longer see your books. Friends and your groups still do.'));
}

export const readNearAsk = (said) => (NO.test(said) ? { no: true } : YES.test(said) ? { yes: true } : null);
export async function answerNearAsk(user, answer, deps, state) {
  if (answer.yes) return changeNearby(user, true, deps, state);
  await deps.shareNearby(user, false);
  return { kind: 'offer_no', state, replies: [say(user.lang, 'No problem! If you change your mind, text "share nearby".')] };
}

// New people are asked once, when they've just added books. Anyone from before turns it on themselves.
export async function nearNudge(user, deps, state, at = Date.now()) {
  if (state.near_asked || !deps.nearbyState || !user.created_date || at - new Date(user.created_date).getTime() > NEW_FOR) return null;
  return (await deps.nearbyState(user)).share === null ? { line: offer(user.lang), state: asking(state) } : null;
}
