// Public groups in the chat (functions/shared/publicGroups.ts; Shimon, December 2026): the one of
// their city for people who don't know anyone on Shelf, the list of all of them, and making a
// group public. He says what others will see before he asks, and nobody is put in a group without
// their own yes.
//
// state.city_ask:      what he asked, and only the next message answers it
//                      { id, name } join this one, { options: [{ id, name }] } which one,
//                      { start: 'Jerusalem Readers' } start one, { open: { id, name } } make it public
// state.knows_nobody:  they said so, so he doesn't bring up inviting friends by himself (inviteNudge)
//
// deps:
//   cityGroup(user)          -> { area, city, lat, lng, group: null | { id, name, joined, members, books } }
//   publicGroups(user)       -> [{ id, name, city, joined, members, books }], nearest first
//   publicGroupCode(id)      -> its invite code, or null when it isn't open
//   myGroup(user, name)      -> { id, name, admin, city, others }, their newest one without a name, or null
//   setPublic(user, id, on)  -> { city, told } for people around their own city
import { metersBetween } from '../../src/lib/bookcases.js';
import { join } from './invite.js';
import { say, sayN } from './lang.js';
import { askArea } from './near.js';
import { NO, YES } from './tasks.js';

const AROUND = 20000; // metres
const MOST = 8;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// Only the plain ones: the model reads the rest ("find_readers" in interpret.js).
export const KNOWS_NOBODY = /\bi (?:really )?(?:don['’]?t|do not) (?:really |actually )?know (?:anyone|anybody|any ?one|any people)(?=\s*(?:[.,!?]|$|here|there|in\b|around|near|yet|on\b|who\b|that\b|using))|(?:^|\s)(?:אני )?(?:עוד )?לא מכירה? (?:כאן |פה )?(?:אף אחד|אף אחת|אנשים)(?=[\s.,!?]|$)/iu;

export function readCity(said, ask) {
  const n = String(said).trim().match(/^(\d)[.!]?$/);
  if (n) return ask.options?.[n[1] - 1] ? { pick: ask.options[n[1] - 1] } : null;
  if (NO.test(said)) return { no: true };
  if (!YES.test(said)) return null;
  return !ask.options ? { yes: true } : ask.options.length === 1 ? { pick: ask.options[0] } : null;
}

const cleared = (state) => ({ ...state, offer: null, browse: null, naming_group: false });

// Something to read until the group has books.
async function bookcases(user, place, deps) {
  const all = await deps.street?.all().catch((e) => { console.error('agent city bookcases', e.message); return []; }) || [];
  const count = all.filter((b) => metersBetween(place, b) <= AROUND).length;
  return count ? sayN(user.lang, count, "There's also {count} street bookcase around there, where anyone can take a book: {url}", 'There are also {count} street bookcases around there, where anyone can take a book: {url}', { url: `${APP_URL}/bookcases` }) : '';
}

export async function offerCity(user, deps, before) {
  const { lang } = user;
  const state = cleared(before);
  const place = await deps.cityGroup(user);
  if (!place.area) return askArea(lang, state, 'city');
  const { city, group } = place;
  const street = await bookcases(user, place, deps);
  const reply = (kind, city_ask, ...parts) => ({ kind, state: { ...state, city_ask }, replies: [parts.filter(Boolean).join('\n\n')] });
  if (group?.joined) {
    return reply('city_none', null, group.members > 1
      ? say(lang, "You're already in {name}, with {count} members.", { name: group.name, count: group.members })
      : say(lang, "You're in {name}, and the first one there.", { name: group.name }),
    say(lang, 'It grows when people pass it on. If you meet someone who likes books, text me "invite to" and the group\'s name, and I\'ll write a message for them.'), street);
  }
  if (group) {
    return reply('city_offer', { id: group.id, name: group.name },
      [
        sayN(lang, group.members, "There's a group for readers around {city}: {name}, with {count} member.", "There's a group for readers around {city}: {name}, with {count} members.", { city, name: group.name }),
        group.books ? sayN(lang, group.books, 'They have {count} book you can borrow.', 'They have {count} books you can borrow.') : say(lang, 'There are no books in it yet.'),
        say(lang, "Anyone who lives nearby can join. Members see each other's names and books."),
      ].join(' '), street, say(lang, 'Do you want to join?'));
  }
  const name = say(lang, '{city} Readers', { city });
  return reply('city_offer', { start: name },
    `${say(lang, "Shelf is new around {city}, so there's no group for readers there yet.", { city })} ${say(lang, "I can start one, {name}. You'd run it, and I'd offer it to people nearby who are looking for readers. Members see each other's names and books.", { name })}`,
    street, say(lang, 'Shall I start it?'));
}

// "What groups are there?"
export async function listGroups(user, deps, before) {
  const { lang } = user;
  const state = cleared(before);
  const all = await deps.publicGroups(user);
  const some = all.filter((g) => !g.joined).slice(0, MOST);
  if (!some.length) {
    const none = all.length ? say(lang, "You're already in every public group.") : say(lang, 'There are no public groups yet.');
    return { kind: 'city_none', state, replies: [`${none} ${say(lang, 'Text "readers near me" and I\'ll help you start one for your area.')}`] };
  }
  return {
    kind: 'groups', state: { ...state, city_ask: { options: some.map(({ id, name }) => ({ id, name })) } },
    replies: [[
      say(lang, 'Public groups, open to anyone nearby:'),
      ...some.map((g, i) => `${i + 1}. ${g.name} (${g.city}): ${sayN(lang, g.members, '{count} member', '{count} members')}, ${sayN(lang, g.books, '{count} book', '{count} books')}`),
      '', say(lang, "Reply with a number to join. Members see each other's names and books."),
    ].join('\n')],
  };
}

// "Make it public", "make Tuesday Club private".
export async function changePublic(user, { name = '', on }, deps, before) {
  const { lang } = user;
  const state = cleared(before);
  const only = (text, next = state) => ({ kind: 'group_public', state: next, replies: [text] });
  const group = await deps.myGroup(user, name);
  if (!group) return only(say(lang, "I couldn't find that group. Text \"groups\" to see yours."));
  if (!group.admin) return only(say(lang, 'Only an admin of {name} can change that.', { name: group.name }));
  if (!on) {
    if (group.city) await deps.setPublic(user, group.id, false);
    return only(say(lang, '✓ {name} is private. Only people with an invitation can join.', { name: group.name }));
  }
  if (group.city) return only(say(lang, '{name} is already public.', { name: group.name }));
  const { area, city } = await deps.cityGroup(user);
  if (!area) return askArea(lang, state, 'open', { name: group.name });
  return only([
    say(lang, "Make {name} public? Anyone around {city} can then find it, join it and see the members' names and books.", { name: group.name, city }),
    group.others ? say(lang, "I'll tell the members first, and open it 3 days later, so anyone who doesn't want that can leave.") : '',
    say(lang, 'Reply yes or no.'),
  ].filter(Boolean).join(' '), { ...state, city_ask: { open: { id: group.id, name: group.name } } });
}

const opened = (lang, { city, told }, name) => (told
  ? say(lang, "✓ I'm telling the members, and in 3 days {name} opens to anyone around {city}.", { name, city: city.name })
  : say(lang, "✓ {name} is public. I'll offer it to people around {city} who are looking for readers.", { name, city: city.name }));

export async function answerCity(user, answer, ask, deps, state) {
  const { lang } = user;
  const only = (kind, text) => ({ kind, state, replies: [text] });
  if (answer.no) return only('offer_no', say(lang, 'No problem!'));
  if (ask.open) {
    const r = await deps.setPublic(user, ask.open.id, true);
    return only('group_public', r.error ? say(lang, "Sorry, that didn't work. Try again in a minute.") : opened(lang, r, ask.open.name));
  }
  const group = answer.pick || (ask.id && ask);
  if (group) {
    const code = await deps.publicGroupCode(group.id);
    if (!code) return only('city_none', say(lang, "{name} isn't open to new people right now.", { name: group.name }));
    return { ...await join(user, code, false, deps, state), kind: 'join' };
  }
  // Someone else may have started one since he asked.
  const now = await deps.cityGroup(user);
  if (!now.area || now.group) return offerCity(user, deps, state);
  const r = await deps.startGroup(user, ask.start);
  if (r.limit) return only('city_none', say(lang, 'The free plan includes one group you run. Shelf Plus ($4 a month) has no limit.'));
  const open = await deps.setPublic(user, r.id, true).catch((e) => { console.error('agent public group', e.message); return { error: true }; });
  return {
    kind: 'start_group', state,
    replies: [[
      open.error ? say(lang, '✓ {name} is ready.', { name: r.name }) : opened(lang, open, r.name),
      say(lang, 'If you know or meet someone who likes books, forward them this next message.'),
    ].join(' '), r.message],
  };
}
