// People who don't know anyone on Shelf, and the groups people can find (functions/shared/findGroups.ts).
// Books are shared only with friends and in private groups (Shimon, 29 December 2026: "why would you
// share it with some random person from the internet"), so Dewey never connects strangers or lists
// people. He names the groups that take new people, where an admin says yes or no to each one, and
// else what they can do instead: a group for people they already meet, and the street bookcases.
//
// state.knows_nobody: they said so, so he doesn't bring up inviting friends by himself (inviteNudge)
// state.group_ask:    what he asked, and only the next message answers it
//                     { options: [{ id, name }] } which one, { words: { id, name } } a line about
//                     themselves for the admins, { open: { id, name } } let people find it
//
// deps:
//   myPlace(user)               -> { lat, lng } of their neighborhood or town, or null
//   groupsToFind(user)          -> [{ id, name, city, members, books, asked }], nearest first
//   askToJoin(user, id, words)  -> { status }
//   myGroup(user, name)         -> { id, name, admin, city, near }, their newest one without a name, or null
//   setFindable(user, id, on)   -> { city } | { error }
import { metersBetween } from '../../src/lib/bookcases.js';
import { say, sayN } from './lang.js';
import { NO, YES } from './tasks.js';

const AROUND = 20000; // metres
const MOST = 8;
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

// "3", "yes", or their line about themselves. Null when they turned to something else.
export function readGroupAsk(said, ask, elsewhere) {
  if (NO.test(said)) return { no: true };
  if (ask.words) return said && !elsewhere && !/[?？؟]\s*$/.test(said) ? { words: said } : null;
  if (ask.open) return YES.test(said) ? { yes: true } : null;
  const n = String(said).trim().match(/^(\d)[.!]?$/);
  const pick = n ? ask.options[n[1] - 1] : ask.options.length === 1 && YES.test(said) && ask.options[0];
  return pick ? { pick } : null;
}

// Those they haven't asked yet, as a numbered list, or null.
async function toFind(user, deps, title) {
  const { lang } = user;
  const all = await deps.groupsToFind?.(user).catch((e) => { console.error('agent groups to find', e.message); return []; }) || [];
  const some = all.filter((g) => !g.asked).slice(0, MOST);
  return some.length ? {
    group_ask: { options: some.map(({ id, name }) => ({ id, name })) },
    text: [
      title,
      ...some.map((g, i) => `${i + 1}. ${g.name} (${g.city}): ${sayN(lang, g.members, '{count} member', '{count} members')}, ${sayN(lang, g.books, '{count} book', '{count} books')}`),
      say(lang, "Reply with a number and I'll ask for you."),
    ].join('\n'),
  } : null;
}

export async function knowsNobody(user, deps, before) {
  const { lang } = user;
  const state = { ...cleared(before), knows_nobody: true };
  const [groups, street] = await Promise.all([
    toFind(user, deps, say(lang, 'On Shelf, people share books with their friends and in groups. These groups take new people, and an admin decides who joins:')),
    bookcases(user, deps),
  ]);
  if (groups) return { kind: 'groups', state: { ...state, group_ask: groups.group_ask }, replies: [`${groups.text}\n\n${street}`] };
  return {
    kind: 'knows_nobody', state,
    replies: [[
      say(lang, "On Shelf, people share books with their friends and in private groups, so I can't introduce you to readers you don't know."),
      ownGroup(lang), street,
    ].join('\n\n')],
  };
}

// "What groups are there?"
export async function listGroups(user, deps, before) {
  const { lang } = user;
  const state = cleared(before);
  const groups = await toFind(user, deps, say(lang, 'Groups you can ask to join. An admin says yes or no:'));
  if (groups) return { kind: 'groups', state: { ...state, group_ask: groups.group_ask }, replies: [groups.text] };
  return { kind: 'groups', state, replies: [`${say(lang, "There's no group you can find by yourself right now. Someone in a group can send you its invitation.")} ${say(lang, 'To invite people to a group you\'re in, text "invite to" and its name.')}`] };
}

// "Let people find Tuesday Club", "make it private".
export async function changeFindable(user, { name = '', on }, deps, before) {
  const { lang } = user;
  const state = cleared(before);
  const only = (text, next = state) => ({ kind: 'group_findable', state: next, replies: [text] });
  const group = await deps.myGroup(user, name);
  if (!group) return only(say(lang, "I couldn't find that group. Text \"groups\" to see yours."));
  const vars = { name: group.name, city: group.near };
  if (!group.admin) return only(say(lang, 'Only an admin of {name} can change that.', vars));
  if (!on) {
    if (group.city) await deps.setFindable(user, group.id, false);
    return only(say(lang, '✓ {name} is hidden. Only people with an invitation can join.', vars));
  }
  if (group.city) return only(say(lang, 'People can already find {name} and ask to join.', vars));
  if (!group.near) return only(say(lang, 'I don\'t know which city {name} is in. Open its page on Shelf, tap Invite people and choose the city there.', vars));
  return only(`${say(lang, "Let people find {name}? Anyone on Shelf could then see its name, photo and city ({city}) and how many members and books it has, and ask to join. An admin says yes or no to each person.", vars)} ${say(lang, 'Reply yes or no.')}`,
    { ...state, group_ask: { open: { id: group.id, name: group.name } } });
}

export async function answerGroupAsk(user, answer, ask, deps, state) {
  const { lang } = user;
  const only = (kind, text, next = state) => ({ kind, state: next, replies: [text] });
  if (answer.no) return only('offer_no', say(lang, 'No problem!'));
  if (ask.open) {
    const r = await deps.setFindable(user, ask.open.id, true);
    return only('group_findable', r.error ? say(lang, "Sorry, that didn't work. Try again in a minute.") : say(lang, "✓ People can now find {name}. I'll tell you when someone asks to join.", ask.open));
  }
  if (answer.pick) {
    return only('group_words', say(lang, "What should the admins of {name} know about you? Write a line, like where you live or who you know there. I'll send it with your name.", answer.pick),
      { ...state, group_ask: { words: answer.pick } });
  }
  const { name } = ask.words;
  const { status } = await deps.askToJoin(user, ask.words.id, answer.words);
  const again = status === 'no_words' ? { ...state, group_ask: ask } : state;
  // What they wrote is for the admins only, and can say where they live, so it isn't recorded.
  return {
    ...only('group_asked', {
      pending: say(lang, "✓ I asked the admins of {name}. If they say yes, you'll hear from me.", { name }),
      member: say(lang, "You're already in {name}.", { name }),
      no_words: say(lang, 'Please write a line about yourself, without links.'),
      too_many: say(lang, "You've asked to join a lot of groups today. Try again tomorrow."),
    }[status] || say(lang, "{name} isn't taking new people right now.", { name }), again), words: '[about themselves]',
  };
}
