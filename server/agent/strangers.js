// People who don't know anyone on Shelf, and questions about public groups. Books are shared only
// with friends and in private groups (Shimon, 29 December 2026: "why would you share it with some
// random person from the internet"), so Dewey never connects strangers or lists people or groups.
// He says so, and what they can do instead: a group for people they already meet, and the street
// bookcases near them.
//
// state.knows_nobody: they said so, so he doesn't bring up inviting friends by himself (inviteNudge)
//
// deps:
//   myPlace(user)   -> { lat, lng } of their neighborhood or town, or null
import { metersBetween } from '../../src/lib/bookcases.js';
import { say, sayN } from './lang.js';

const AROUND = 20000; // metres
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// Only the plain ones: the model reads the rest ("find_readers" in interpret.js).
export const KNOWS_NOBODY = /\bi (?:really )?(?:don['’]?t|do not) (?:really |actually )?know (?:anyone|anybody|any ?one|any people)(?=\s*(?:[.,!?]|$|here|there|in\b|around|near|yet|on\b|who\b|that\b|using))|(?:^|\s)(?:אני )?(?:עוד )?לא מכירה? (?:כאן |פה )?(?:אף אחד|אף אחת|אנשים)(?=[\s.,!?]|$)/iu;

const cleared = (state) => ({ ...state, offer: null, browse: null, naming_group: false });
const ownGroup = (lang) => say(lang, 'If you\'re in a book club or a WhatsApp group, text "start a group for" and its name, and I\'ll write an invitation for everyone there.');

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

export async function knowsNobody(user, deps, state) {
  const { lang } = user;
  return {
    kind: 'knows_nobody', state: { ...cleared(state), knows_nobody: true },
    replies: [[
      say(lang, "On Shelf, people share books with their friends and in private groups, so I can't introduce you to readers you don't know."),
      ownGroup(lang), await bookcases(user, deps),
    ].join('\n\n')],
  };
}

// "What groups are there?", "make my group public".
export const groupsArePrivate = (user, state) => ({
  kind: 'groups_private', state: cleared(state),
  replies: [`${say(user.lang, 'Every group on Shelf is private: only people with an invitation can join.')} ${say(user.lang, 'To invite people to a group you\'re in, text "invite to" and its name.')}`],
});
