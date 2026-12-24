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
//   findBooks(user, { title, author }) -> { mine: [{ book_id, title, author, owner, source, group_name, group_id, status }], elsewhere: number }
//   requestBorrow(user, option)         -> optional; asks the owner (requestBook)
//   watchBook(user, option)             -> optional; tells them when a lent-out copy is back (joinWaitlist)

const QUESTION = [
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:does|do)\s+(?:any(?:one|body)|some(?:one|body)|any of my friends|my friends)\s+(?:have|has|own)\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:who|any(?:one|body)|some(?:one|body))\s+(?:has|have|got|owns)\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:i'?m|i am)\s+looking\s+for\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?looking\s+for\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:can|could|may)\s+i\s+borrow\s+(.+)$/i,
  /^(?:hi|hey|hello)?[\s,!]*(?:dewey[\s,!]*)?(?:i\s+want|i'?d\s+like|i\s+would\s+like)\s+to\s+(?:borrow|read)\s+(.+)$/i,
  /^(?:find|search(?:\s+for)?)\s+(.+)$/i,
];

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
    const by = q.match(/^(.+?)\s+by\s+(.+)$/i);
    if (by) [q, author] = [by[1].trim(), by[2].trim()];
    q = q.replace(/^["“'‘]|["”'’]$/g, '').trim();
    if (q.length >= 2) return { title: q, author };
  }
  return null;
}

const who = (o) => (o.source === 'group' && o.group_name ? `${o.owner} (${o.group_name})` : o.owner);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function handleFind(user, query, deps, state) {
  const { mine = [], elsewhere = 0 } = await deps.findBooks(user, query);
  const name = mine[0]?.title?.split(':')[0] || query.title;
  const free = mine.filter((o) => o.status === 'available');
  const out = mine.filter((o) => o.status !== 'available');

  if (free.length === 1) {
    const o = free[0];
    return {
      state: { ...state, offer: { kind: 'borrow', options: [o] } },
      replies: [`📚 ${who(o)} has ${name}. Want me to ask to borrow it?`],
    };
  }
  if (free.length > 1) {
    const shown = free.slice(0, 5);
    return {
      state: { ...state, offer: { kind: 'borrow', options: shown } },
      replies: [[`📚 ${plural(free.length, 'person', 'people')} you know ${free.length === 1 ? 'has' : 'have'} ${name}:`,
        ...shown.map((o, i) => `${i + 1}. ${who(o)}`),
        'Reply with a number and I\'ll ask to borrow it.'].join('\n')],
    };
  }
  if (out.length) {
    const o = out[0];
    return {
      state: { ...state, offer: deps.watchBook ? { kind: 'watch', options: [o] } : null },
      replies: [`${who(o)} has ${name}, but it's lent out right now.${deps.watchBook ? ' Want me to tell you when it\'s back?' : ''}`],
    };
  }
  const lines = [`None of your friends or groups has ${name} yet.`];
  if (elsewhere) lines.push(`${plural(elsewhere, 'other person', 'other people')} on Shelf ${elsewhere === 1 ? 'has' : 'have'} it. I can't ask them for you yet, but it's coming.`);
  else lines.push('Nobody else on Shelf has it either.');
  return { state: { ...state, offer: null }, replies: [lines.join(' ')] };
}

// A reply to "Want me to ask to borrow it?": yes, no, or a number.
const YES = /^(?:y|yes|yeah|yep|yup|sure|ok|okay|please|yes please|do it|go ahead|ask|ask them|ask (?:him|her)|👍)(?:\b|$)/i;
const NO = /^(?:n|no|nope|nah|no thanks|don'?t|never ?mind|skip)(?:\b|$)/i;
export function readOffer(text, offer) {
  const t = String(text || '').trim().replace(/[.!]+$/, '');
  if (!offer?.options?.length || !t) return null;
  const num = t.match(/^#?(\d+)$/) || t.match(/^(?:yes|ok|ask|number)\s*#?(\d+)$/i);
  if (num) {
    const n = Number(num[1]);
    return n >= 1 && n <= offer.options.length ? { pick: offer.options[n - 1] } : null;
  }
  if (NO.test(t)) return { no: true };
  if (YES.test(t) && offer.options.length === 1) return { pick: offer.options[0] };
  return null;
}

export async function handleOffer(user, answer, deps, state) {
  const offer = state.offer;
  // A list of available books stays on offer, so they can ask for several.
  const next = { ...state, offer: offer.browse && offer.options.length > 1 && !answer.no ? offer : null };
  if (answer.no) return { state: next, replies: ['OK, I won\'t ask.'] };
  const o = answer.pick;
  try {
    if (offer.kind === 'watch') {
      await deps.watchBook(user, o);
      return { state: next, replies: [`✓ I'll tell you when ${o.title.split(':')[0]} is back.`] };
    }
    await deps.requestBorrow(user, o);
    return { state: next, replies: [`✓ Asked ${o.owner} for ${o.title.split(':')[0]}. They'll say yes or no, and you'll hear back.`] };
  } catch (e) {
    console.error('agent offer', e.message);
    return { state: next, replies: [`Sorry, I couldn't send that: ${e.message}`] };
  }
}
