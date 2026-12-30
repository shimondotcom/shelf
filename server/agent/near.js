// "Which of my friends have libraries near me?", and "I live in Baka": where books are.
//
// Dewey keeps an area, never an address (functions/shared/area.ts), and asks for it only when
// someone wants to know what's near them. They type it or share their location in WhatsApp.
// What they typed isn't kept with the conversation, because it can be a street: `words` holds
// only the area.
//
// deps:
//   nearby(user)          -> { area, alone, people: [{ who, area, group_name, near, rank, count }] }
//   setArea(user, where)  -> { area } | { error: 'not_found' | 'too_many' }; where: { place } | { lat, lng }
//   myArea(user)          -> 'Baka, Jerusalem' or ''

import { say, sayN } from './lang.js';
import { join, nobodyYet } from './invite.js';
import { reaction } from './react.js';
import { changeNearby, readersNearby, theMap, withoutArea } from './strangers.js';
import { NO } from './tasks.js';

export const AREA = ['nearby', 'set_area', 'forget_area'];

const MOST = 8;

// "near me", which is never part of a title: "who has books near me?"
export const NEAR_ME = /(?:^|\s)(?:near (?:me|us|by|here)|nearby|close to me|around (?:me|here)|in my (?:area|neighbou?rhood|town))(?=\W|$)|לידי|ליד הבית|קרוב(?:ים|ות|ה)? אלי|באזור שלי|בשכונה שלי|בסביבה|cerca de m[ií]|près de (?:moi|chez moi)|in meiner nähe|perto de mim|قريب[ةه]? مني|بالقرب مني|मेरे (?:पास|नज़दीक|आसपास) के|离我近|我附近|附近/i;

// A short answer to "What neighborhood or town are you in?". Longer ones go to the model.
const QUESTION = /[?？؟]|^(?:how|what|why|where|when|who|is|are|do|does|can|i|i'm|we|in|איך|מה|למה|איפה|מתי|מי|אני|אנחנו)(?=\s|$)/i;
export function readArea(said, ask) {
  const t = String(said || '').trim();
  if (!ask || !t) return null;
  if (NO.test(t)) return { no: true };
  return t.length <= 80 && t.split(/\s+/).length <= 6 && /\p{L}/u.test(t) && !QUESTION.test(t) && !reaction(t) ? { place: t } : null;
}

const askArea = (lang, state, then) => ({
  kind: 'area_ask',
  state: { ...state, offer: null, browse: null, naming_group: false, area_ask: { then } },
  replies: [say(lang, 'What neighborhood or town are you in? Type it, or share your location here. Just the area, no street needed.')],
});

const whose = (lang, p) => (p.group_name ? `${say(lang, p.who)} (${p.group_name})` : p.area ? `${say(lang, p.who)} (${p.area})` : say(lang, p.who));

export async function handleNearby(user, deps, state) {
  const { lang } = user;
  const { area, alone, people } = await deps.nearby(user);
  const only = (...lines) => ({ kind: 'nearby', state, replies: [lines.filter(Boolean).join('\n')] });
  if (alone) return deps.nearbyState ? readersNearby(user, deps, state) : only(nobodyYet(lang));
  if (!area) return askArea(lang, state, 'nearby');
  const near = people.filter((p) => p.near);
  const unknown = people.filter((p) => !p.near && !p.area && !p.group_name).length;
  const rest = unknown ? sayN(lang, unknown, "{count} other friend hasn't told me where their books are.", "{count} other friends haven't told me where their books are.") : '';
  if (near.length) {
    return only(
      say(lang, '📍 Near you, in and around {area}:', { area }),
      ...near.slice(0, MOST).map((p) => sayN(lang, p.count, '• {who}: {count} book', '• {who}: {count} books', { who: whose(lang, p) })),
      near.length > MOST ? say(lang, 'And {count} more.', { count: near.length - MOST }) : '',
      rest,
    );
  }
  const closest = people.find((p) => p.area);
  return only(
    [say(lang, 'Nobody you know has books near {area} yet.', { area }), closest && say(lang, 'The closest is {who}, in {area}.', { who: say(lang, closest.who), area: closest.area })].filter(Boolean).join(' '),
    rest,
  );
}

// where: { place } | { lat, lng } | { no }. ask: what he had asked, if he had.
export async function handleArea(user, where, deps, state, ask = null) {
  const { lang } = user;
  const answer = (text, words, next = state) => ({ kind: 'area', state: next, words, replies: [text] });
  // He asked because they used a friend's invite link: now they can be connected, or not.
  const joining = ask?.then === 'join' ? async (first, words) => {
    const r = await join(user, ask.code, false, deps, state, { asked: true });
    return { ...r, kind: 'join', words, replies: [[first, r.replies[0]].filter(Boolean).join('\n\n'), ...r.replies.slice(1)] };
  } : null;
  if (where.no && ask?.then === 'map') return withoutArea(user, deps, state);
  if (where.no) return joining ? joining('', 'no') : answer('👍', 'no');
  if (!where.place && where.lat === undefined) {
    const area = await deps.myArea(user);
    return area
      ? answer(say(lang, 'Your books are in {area}. If you move, just tell me the new neighborhood or town.', { area }))
      : askArea(lang, state, null);
  }
  // The neighborhood of a town they gave before (strangers.js).
  const town = ask?.then === 'hood' ? ask.town : '';
  let r;
  try {
    r = await deps.setArea(user, town && where.place && !where.place.includes(town) ? { place: `${where.place}, ${town}` } : where);
    if (town && r.area === town) r = { error: 'not_found' };
  } catch (e) {
    console.error('agent area', e.message);
    if (joining) return joining('', '[place]');
    return answer(say(lang, 'Sorry, something went wrong on my end. Try that again in a minute.'), '[place]');
  }
  if (joining && r.error && (ask.again || r.error === 'too_many')) return joining('', '[place]');
  if (r.error === 'too_many') return answer(say(lang, "That's a lot of moves for one day! Try again tomorrow."), '[place]');
  if (r.error) {
    // Asks once more, then lets it go.
    const again = ask?.again ? state : { ...state, area_ask: { then: null, ...ask, again: true } };
    return answer(say(lang, "I couldn't find that place. Try the neighborhood and the town, like Baka, Jerusalem."), '[place]', again);
  }
  if (joining) return joining(say(lang, '✓ Got it, {area}. Your friends can see that.', { area: r.area }), r.area);
  const saved = say(lang, '✓ Got it, your books are in {area}. Friends can see that, and people in your groups only see whether you\'re near them.', { area: r.area });
  if (ask?.then === 'map') {
    const r2 = await theMap(user, deps, state);
    return { ...r2, words: r.area, replies: [[say(lang, '✓ Got it, {area}.', { area: r.area }), r2.replies[0]].filter(Boolean).join('\n\n')] };
  }
  const next = { nearby: () => handleNearby(user, deps, state), readers: () => readersNearby(user, deps, state), share: () => changeNearby(user, true, deps, state) }[ask?.then];
  if (!next) return answer(saved, r.area);
  const list = await next();
  return { ...list, words: r.area, replies: [`${saved}\n\n${list.replies[0]}`] };
}

export async function forgetArea(user, deps, state) {
  await deps.setArea(user, { place: '' });
  await deps.forgetPlace?.(user); // the address they remember for handing over books is also where they are
  return { kind: 'area', state, replies: [say(user.lang, "✓ I've forgotten where your books are.")] };
}
