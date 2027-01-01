// "Who has Piranesi?": find a book on the shelves of people you're connected to.
//
// Search order and privacy:
//   1. Friends and the lending groups you're in (the same books getFriendBooks shows
//      on the website). Their names are shown: you can already see their shelves.
//   2. Everyone else on Shelf: only a count. Their names stay private; asking a
//      stranger needs the owner to agree first, which isn't built yet.
// Personal (not for lending) books are never searched.
//
// deps:
//   findBooks(user, { title, author }) -> { mine: [{ book_id, title, author, owner, source, group_name, group_id, status, area, near }], elsewhere: number }
//   matchBooks(user, words, query)      -> optional; the same kind of options, each with `name`: the ones they may mean (match.js)
//   requestBorrow(user, option)         -> optional; asks the owner (requestBook)
//   watchBook(user, option)             -> optional; tells them when a lent-out copy is back (joinWaitlist)

import { say, sayN } from './lang.js';
import { warm } from './cheer.js';
import { wishOffer, saved } from './wishes.js';
import { holdRequest, mustShare, yourTurn } from './shareFirst.js';

const QUESTION = [
  // Hebrew: "למישהו יש את X?", "מי יש לו X", "יש למישהו X", "אני מחפש/ת X", "מחפשת את X"
  /^(?:היי|הי|שלום)?[\s,!]*(?:דיואי[\s,!]*)?(?:ל?מישהו|למי|מי)\s+(?:יש(?:\s+לו|\s+לה)?)\s+(?:את\s+)?(.+)$/,
  /^(?:היי|הי|שלום)?[\s,!]*(?:דיואי[\s,!]*)?יש\s+(?:למישהו|לאנשהו|למישהי)\s+(?:את\s+)?(.+)$/,
  /^(?:היי|הי|שלום)?[\s,!]*(?:דיואי[\s,!]*)?(?:אני\s+)?(?:מחפש|מחפשת|מחפשים)\s+(?:את\s+)?(.+)$/,
  /^(?:היי|הי|שלום)?[\s,!]*(?:דיואי[\s,!]*)?(?:אפשר|אוכל)\s+לשאול\s+(?:את\s+)?(.+)$/,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:does|do)\s+(?:any(?:one|body)|some(?:one|body)|any of my friends|my friends)\s+(?:have|has|own)\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:who|any(?:one|body)|some(?:one|body))\s+(?:has|have|got|owns)\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:i'?m|i am)\s+looking\s+for\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?looking\s+for\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:can|could|may)\s+i\s+borrow\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:i\s+want|i'?d\s+like|i\s+would\s+like)\s+to\s+(?:borrow|read)\s+(.+)$/i,
  /^(?:find|search(?:\s+for)?)\s+(.+)$/i,
  /^(?:למצוא|לחפש|חפש|תמצא|תחפש)\s+(?:את\s+)?(?!ספר$)(.+)$/,
];

// "Who has that?", "do you have it?": the book was named earlier, so the model works out which.
// A capital "It" is the novel.
const POINTING = /^(?:it|[Tt]hat|[Tt]his|[Tt]hem|[Tt]hose|[Tt]hese|(?:[Tt]hat|[Tt]his|the (?:first|second|third|last)) (?:one|book)|זה|אותו|אותה|אותם|את זה|הספר הזה)$/;

// "anyone have Piranesi by Susanna Clarke?" -> { title: 'Piranesi', author: 'Susanna Clarke' }
export function askedFor(text) {
  const t = String(text || '').trim();
  for (const re of QUESTION) {
    const m = t.match(re);
    if (!m) continue;
    let q = m[1].replace(/[?.!]+$/, '').trim()
      .replace(/^(?:a\s+copy\s+of|the\s+book|a\s+book\s+called|the\s+novel)\s+/i, '')
      .replace(/^["“'‘]|["”'’]$/g, '').trim();
    let author = '';
    const by = q.match(/^(.+?)\s+(?:by|מאת|של)\s+(.+)$/i);
    if (by) [q, author] = [by[1].trim(), by[2].trim()];
    q = q.replace(/^["“'‘]|["”'’]$/g, '').trim();
    if (POINTING.test(q)) return null;
    if (q.length >= 2) return { title: q, author };
  }
  return null;
}

// "Dana (Baka)", or "Yossi (Book club, near you)": friends see the area, people in a group only
// whether it's near.
export function who(o, lang) {
  const about = o.source === 'group' ? [o.group_name, o.near && say(lang, 'near you')] : o.source === 'nearby' ? [say(lang, 'near you')] : [o.area];
  if (o.owner === 'A reader near you') return say(lang, o.owner);
  const said = about.filter(Boolean).join(', ');
  return said ? `${o.owner} (${said})` : o.owner;
}

// From a reader nearby: they hear about the deposit before they ask (functions/shared/nearby.ts).
export const depositLine = (lang, options) => {
  const amount = options.find((o) => o.deposit)?.deposit;
  return amount ? say(lang, "Someone who doesn't know you will usually ask for a deposit, about {amount}. You save a card, and it's charged only if the book never comes back.", { amount }) : '';
};

const under = (line) => (line ? `\n\n${line}` : '');

const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const holder = (o) => [o.owner, o.group_id || o.group_name, o.area].join('|');

// Two different books can share a main title ("The Power of …"), also on one person's shelf:
// the one they named in full, if there is one, and never the same book of the same person twice.
function distinct(options, title) {
  const exact = options.filter((o) => plain(o.title) === plain(title));
  const seen = new Set();
  return (exact.length ? exact : options).filter((o) => {
    const k = `${holder(o)}|${plain(o.title)}`;
    return !seen.has(k) && seen.add(k);
  });
}

// No such title: is it one of the books they could borrow, half remembered? Null when it isn't.
async function guess(user, words, query, deps, state) {
  const { lang } = user;
  const found = await deps.matchBooks(user, words, query).catch((e) => { console.error('agent match', e.message); return []; });
  const free = found.filter((o) => o.status === 'available');
  const offer = (kind, options) => ({ ...state, offer: { kind, options, guess: true } });
  if (free.length > 1) {
    return { kind: 'find_free', state: offer('borrow', free), replies: [[say(lang, '📚 Could it be one of these?'),
      ...free.map((o, i) => `${i + 1}. ${o.name}${o.author ? ` ${say(lang, 'by')} ${o.author}` : ''} (${who(o, lang)})`),
      say(lang, "Reply with a number and I'll ask to borrow it.")].join('\n') + under(depositLine(lang, free))] };
  }
  const o = free[0] || (deps.watchBook && found[0]);
  if (!o) return null;
  return free.length
    ? { kind: 'find_free', state: offer('borrow', [o]), replies: [say(lang, '📚 I think you mean {name}. {who} has it. Want me to ask to borrow it?', { name: o.name, who: who(o, lang) }) + under(depositLine(lang, [o]))] }
    : { kind: 'find_lent', state: offer('watch', [o]), replies: [say(lang, "📚 I think you mean {name}. {who} has it, but it's lent out right now. Want me to tell you when it's back?", { name: o.name, who: who(o, lang) })] };
}

// The one he guessed isn't it.
const notThatOne = (lang, state) => ({ kind: 'find_none', state: { ...state, offer: null }, replies: [say(lang, "OK, not that one. What else do you remember about it? The author, the cover or what it's about.")] });
export const rejectsGuess = (user, state) => (state.offer?.guess ? notThatOne(user.lang, state) : null);

// query.about: what they said about a book they only describe; its title can then be empty.
// words: their message.
export async function handleFind(user, query, deps, state, words = '') {
  const lang = user.lang;
  let { mine = [], elsewhere = 0 } = query.title ? await deps.findBooks(user, query) : {};
  // "Rayuela de Julio Cortázar": the "de" may be part of the title, so look for the whole
  // thing first and split it only when nobody has that.
  const split = !mine.length && !elsewhere && !query.author && ['es', 'fr', 'pt', 'de'].includes(lang) && query.title.match(/^(.+)\s(?:de |von |d['’])(\p{Lu}.+)$/u);
  if (split) {
    const shorter = { title: split[1].trim(), author: split[2].trim() };
    const r = await deps.findBooks(user, shorter);
    if (r.mine?.length || r.elsewhere) [query, mine, elsewhere] = [shorter, r.mine || [], r.elsewhere || 0];
  }
  const free = distinct(mine.filter((o) => o.status === 'available'), query.title);
  const out = mine.filter((o) => o.status !== 'available');
  // Some catalogues run the subtitle on without a colon: then the part they named is enough.
  const full = (free[0] || mine[0])?.title || '';
  const name = query.title?.includes(' ') && full.toLowerCase().startsWith(`${query.title.toLowerCase()} `) ? full.slice(0, query.title.length) : full.split(':')[0] || query.title;

  if (free.length === 1) {
    const o = free[0];
    return {
      kind: 'find_free',
      state: { ...state, offer: { kind: 'borrow', options: [o] } },
      replies: [say(lang, '📚 {who} has {name}. Want me to ask to borrow it?', { who: who(o, lang), name }) + under(depositLine(lang, [o]))],
    };
  }
  if (free.length > 1) {
    const shown = free.slice(0, 5);
    const people = new Set(free.map(holder)).size;
    // One person with several: which is which is in the titles.
    const which = (o) => (people < free.length ? `${o.title}, ${who(o, lang)}` : who(o, lang));
    return {
      kind: 'find_free',
      state: { ...state, offer: { kind: 'borrow', options: shown } },
      replies: [[free.some((o) => o.source === 'nearby') ? say(lang, '📚 These people have {name}:', { name }) : sayN(lang, people, '📚 {count} person you know has {name}:', '📚 {count} people you know have {name}:', { name }),
        ...shown.map((o, i) => `${i + 1}. ${which(o)}`),
        say(lang, "Reply with a number and I'll ask to borrow it.")].join('\n') + under(depositLine(lang, shown))],
    };
  }
  if (out.length) {
    const o = out[0];
    return {
      kind: 'find_lent',
      state: { ...state, offer: deps.watchBook ? { kind: 'watch', options: [o] } : null },
      replies: [[say(lang, "{who} has {name}, but it's lent out right now.", { who: who(o, lang), name }), deps.watchBook ? say(lang, "Want me to tell you when it's back?") : ''].filter(Boolean).join(' ')],
    };
  }
  const about = query.about || words || query.title;
  const maybe = deps.matchBooks && (query.about || !elsewhere) ? await guess(user, `${about} ${words}`, query, deps, state) : null;
  if (maybe) return maybe;
  if (!query.title) return { kind: 'find_none', state: { ...state, offer: null, awaiting_title: true }, replies: [say(lang, "I couldn't find that one among your friends' books. Do you remember the title or the author?")] };
  const lines = [say(lang, 'None of your friends or groups has {name} yet.', { name })];
  if (elsewhere) lines.push(sayN(lang, elsewhere, "{count} other person on Shelf has it. I can't ask them for you yet, but it's coming.", "{count} other people on Shelf have it. I can't ask them for you yet, but it's coming."));
  else if (!deps.addWish) lines.push(say(lang, 'Nobody else on Shelf has it either.'));
  if (deps.addWish) lines.push(say(lang, 'Want me to tell you when one of them does?'));
  return { kind: 'find_none', state: { ...state, offer: deps.addWish ? wishOffer(query) : null }, replies: [lines.join(' ')] };
}

// A reply to "Want me to ask to borrow it?": yes, no, or a number.
const YES = /^(?:(?:y|yes|yeah|yep|yup|sure|ok|okay|please|yes please|do it|go ahead|ask|ask them|ask (?:him|her))(?:\b|$)|👍|(?:כן|בטח|אוקיי|אוקי|יאללה|סבבה|בבקשה|תבקש|כן בבקשה)(?=$|[\s,.!]))/i;
const NO = /^(?:(?:n|no|nope|nah|no thanks|don'?t|never ?mind|skip)(?:\b|$)|(?:לא|לא תודה|עזוב|אל תבקש|דלג)(?=$|[\s,.!]))/i;
const NOT_IT = /\bnot (?:it|that|this|the one|the book|what)\b|לא (?:זה|הספר|לזה)/i;
export function readOffer(text, offer) {
  const t = String(text || '').trim().replace(/[.!]+$/, '');
  if (!offer?.options?.length || !t) return null;
  const num = t.match(/^#?(\d+)$/) || t.match(/^(?:yes|ok|ask|number|כן|מספר)\s*#?(\d+)$/i);
  if (num) {
    if (offer.suggested) return null; // he gave no numbers (suggest.js)
    const n = Number(num[1]);
    return n >= 1 && n <= offer.options.length ? { pick: offer.options[n - 1] } : null;
  }
  if (NOT_IT.test(t)) return null; // "No, that's not it" is about the answer, not the offer
  if (NO.test(t)) return { no: true };
  if (YES.test(t) && offer.options.length === 1) return { pick: offer.options[0] };
  return null;
}

export async function handleOffer(user, answer, deps, state) {
  const lang = user.lang;
  const offer = state.offer;
  if (answer.no && offer.guess) return notThatOne(lang, state);
  // A list of available books stays on offer, so they can ask for several.
  const next = { ...state, offer: offer.browse && offer.options.length > 1 && !answer.no ? offer : null, ...(offer.suggested && answer.pick && { borrow_nudge: { ...state.borrow_nudge, yes: true } }) };
  if (offer.kind === 'wish' || answer.pick?.wish) {
    if (answer.no) return { kind: 'offer_no', state: next, replies: ['👍'] };
    await deps.addWish(user, answer.pick);
    return { kind: 'wish', state: next, replies: [saved(lang, answer.pick.title)] };
  }
  if (answer.no) return { kind: 'offer_no', state: next, replies: [say(lang, "OK, I won't ask.")] };
  const o = answer.pick;
  try {
    if (offer.kind === 'watch') {
      await deps.watchBook(user, o);
      return { kind: 'watch', state: next, replies: [say(lang, "✓ I'll tell you when {title} is back.", { title: o.title.split(':')[0] })] };
    }
    await deps.requestBorrow(user, o);
    return { asked: true, ...(offer.suggested && { suggest: 'taken' }), from_group: o.source === 'group', kind: 'borrow_request', state: next, replies: [warm(lang, say(lang, "✓ Asked {owner} for {title}. They'll say yes or no, and you'll hear back.", { owner: say(lang, o.owner), title: o.title.split(':')[0] }), 'asked')] };
  } catch (e) {
    // Their second book from people who aren't friends, with none of their own on Shelf (shareFirst.js).
    if (mustShare(e)) return { kind: 'share_first', photo_tip: true, state: holdRequest(next, o, (deps.now?.() || new Date()).getTime()), replies: [yourTurn(lang, o)] };
    console.error('agent offer', e.message);
    return { kind: 'error', state: next, replies: [say(lang, "Sorry, I couldn't send that: {error}", { error: e.message })] };
  }
}
