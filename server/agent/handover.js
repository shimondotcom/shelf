// Helping an approved book change hands: "he can pick it up from my place", "let's meet on
// Sunday", and the buttons under a yes (functions/shared/handover.ts has the rules).
//
// The lender leaves the book somewhere, or either of them suggests a time and place. Dewey asks
// what to pass on, shows it, and sends it only after a yes. It can be an address with a door
// code, so messages here are recorded without their words (`hush`), and what they typed stays in
// state.hand only until they answer. The last place a lender gave is remembered (pickup_place in
// functions/shared/handover.ts), and shown ready to send for the next book.
//
// deps (taskDeps.js):
//   openHandovers(user) -> [{ id, role, at, title, who, phone, friend, stranger, plan, place }] approved, from either side
//   arrange(user, id, action, text, remember, photo), pickedUp(user, id), forgetPlace(user)
//   remindPickup(user, id) -> { sent }
//   expired(user, id) -> a request that ended because nobody picked the book up, or null; requestBorrow(user, option) as in find.js
//   keepPhoto(user, image) -> path, openPhoto(user, path), dropPhoto(user, path), photoLink(path)
//
// A photo of where the book is goes along with the place, or on its own to someone who has the
// address (`how: 'photo'`). It's kept as a draft (`photo`) until they answer. `guess`: it came by
// itself, so it may be books for their shelf after all.
// `all`: more than one book, left in the same place for several people.
import { planText } from '../shared/handover.js';
import { keptUntil, mayWarn, wasWarned } from '../shared/pickupLimit.js';
import { holdRequest, mustShare, yourTurn } from './shareFirst.js';
import { templateReply } from '../shared/whatsappTemplates.js';
import { say } from './lang.js';
import { warm } from './cheer.js';
import { NO, YES, byTitle, sameName, startTask } from './tasks.js';
import { findOnShelf } from './conversation.js';

const HOUR = 3600000;
const PAGE = 9;
// To "do you have it yet?"
const NOT_YET = /^(?:(?:no|nope|לא),? ?)?(?:not yet|עוד לא|עדיין לא|todavía no|aún no|pas encore|noch nicht|ainda não|ليس بعد|لسه|अभी नहीं|还没)|^(?:no|nope|לא)(?=[\s,.!]|$)|^(?:sorry,? )?(?:i )?(?:have ?n['’]?t|did ?n['’]?t|have not|did not)(?=[\s,.!]|$)/i;
const GOT_IT = /^(?:yes|yeah|yep|yup|done|i did|i do|(?:he|she|they) (?:did|does|do)|כן)(?=[\s,.!]|$)/i;
// To "does she know where you live?", with what follows a plain yes or no left out.
const KNOWS = /^(?:yes|yeah|yep|yup|כן)[\s,.!]+(?:(?:he|she|they) (?:do|does|knows?)(?: where(?: i live)?)?|of course|sure|יודעת?|יודעים|בטח)[\s.!]*$|^(?:he|she|they) (?:do|does|knows?)(?: where i live)?[\s.!]*$/i;
const KNOWS_NOT = /^(?:(?:no|nope|לא)[\s,.!]+)?(?:(?:he|she|they) (?:do ?n['’]?t|does ?n['’]?t|do not|does not)(?: know)?(?: where(?: i live)?)?|(?:i )?do ?n['’]?t think so|not sure|לא יודעת?|לא יודעים|לא בטוחה?)[\s.!]*$/i;
// "Both", to "which one?" and in "both are ready for pickup".
const ALL = /\b(?:both|all (?:of (?:them|these)|three|four)|each of them|everyone|(?:the )?two of them|ambos|los dos|las dos|todos|tous|(?:tous |toutes )?les deux|beide|alle|os dois|as duas)\b|^all[\s.!]*$|(?<!\p{L})[ול]?(?:שניהם|שתיהן|כולם|לכולם|לשניהם)(?!\p{L})|كلاهما|الاثنين|الكل|दोनों|सभी|两个都|两本都|全部|都要/iu;
export const saysAll = (text) => ALL.test(String(text || ''));
// "It's here", with a photo or right after one: it says nothing the photo doesn't.
const HERE = /^(?:(?:yes|yeah|no+|hey|hi)[\s,.!]+)?(?:(?:it['’]?s|they['’]?re|this is|it is|they are|(?:the )?books? (?:is|are)|i['’]?m telling you|here(?:['’]s| is))\s+)?(?:right |over )?(?:here|where (?:it|they|the books?)(?:['’]?s| is| are)?(?: is| are)?|the (?:place|spot|location))[\s.!]*$|\bthis is the (?:location|place|spot)\b|^for (?:them|him|her|\p{L}+) to (?:pick (?:it |them )?up|collect|find)|^(?:זה |הם |הספרים )?(?:כאן|פה)[\s.!]*$|זה המקום|^כדי שיאספו/iu;
const PICKUP_WORDS = /\bpick(?:ed|ing|s)?[\s-]?(?:it |them |the books? )?up\b|\bcollect|\bcome (?:and )?get\b|(?:לאסוף|אספו|אסף|אספה|יאסוף|תאסוף|איסוף)/iu;
const OTHER = /\b(?:other|another|different|wrong)\b|אחר|השני/i;

// The answer to "would you like us to set up a courier?" (courier_offer), or null.
const COURIER = /\bcourier|\bdeliver|\bwolt\b|שליח|משלוח|וולט/i;
const CANCEL = /^(?:please )?cancel\b|\b(?:don['’]?t|do not|no longer) (?:need|want)\b|^ביטול|לבטל|לא צריך|כבר לא|אין צורך/i;
function readOffer(said, written) {
  const is = (re) => re.test(said) || re.test(written);
  if (is(COURIER)) return /\b(?:no|not|don['’]?t|without)\b|(?<!\p{L})(?:לא|בלי)(?!\p{L})/iu.test(`${said} ${written}`) ? null : { courier: true };
  if (is(CANCEL)) return { cancel: true };
  if (YES.test(said)) return { courier: true };
  return NOT_YET.test(said) && said.split(/\s+/).length < 4 ? { notYet: true } : null;
}

// The answer to "your request will be cancelled tomorrow" (pickup_last_call), or null. A plain "yes"
// or "no" could mean either, so both keep the book for them: nothing is lost that way.
const HAVE = /\bi(?:['’]ve| have)? (?:already )?(?:(?:have|got|took|collected) (?:it|the book|that)|picked)\b|\balready (?:have|got|picked)\b|^picked (?:it )?up\b|כבר אצלי|לקחתי|אספתי/i;
const COMING = /\b(?:still|come|coming|tomorrow|later|soon|today|tonight|wait|keep|want|will|i['’]ll|sorry|more time|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|עדיין|מחר|היום|הערב|אבוא|אגיע|אאסוף|רוצ|יום |שבוע|סליחה/i;
function readLastCall(said, written) {
  const is = (re) => re.test(said) || re.test(written);
  const later = /\b(?:not|haven['’]?t|didn['’]?t|will|i['’]ll|tomorrow)\b|(?<!\p{L})(?:לא|מחר)(?!\p{L})/iu.test(`${said} ${written}`);
  if (is(/\b(?:don['’]?t|do not) cancel|לא לבטל|אל תבטל/i)) return { notYet: true };
  if (is(CANCEL)) return { cancel: true };
  if (is(HAVE) && !later) return { got: true };
  return said.split(/\s+/).length < 25 && (YES.test(said) || NO.test(said) || is(NOT_YET) || is(COMING)) ? { notYet: true } : null;
}

// "hand:pickup:<request id>" -> { act, id }
export function handButton(payload) {
  const m = String(payload || '').match(/^hand:(pickup|meet|where|ok|other|got|notyet|courier|cancel|again):([\w-]+)$/);
  return m ? { act: m[1], id: m[2] } : null;
}

const short = (t) => String(t).split(':')[0].trim();
const out = (state, hand, ...replies) => ({
  kind: 'handover', hush: true, words: '[handover]',
  // Whatever he asked before is dropped, so a later "yes" can't set it off.
  state: { ...state, hand: hand && { ...hand, at: Date.now() }, task: null, offer: null, browse: null, naming_group: false, awaiting_title: false, reading: null, area_ask: null, isbn_ask: null, feedback: false, forget: false,
    pending: [], recent_dupes: [] },
  replies,
});
const vars = (h, lang) => ({ title: short(h.title), name: say(lang, h.who) });
const keep = ({ id, role, title, who, phone, stranger, unknown, photo, guess, all }) => ({
  id, role, title, who, phone, stranger, unknown, ...(photo && { photo }), ...(guess && { guess }), ...(all && { all }),
});
const named = (lang, words) => new Intl.ListFormat(lang === 'pt' ? 'pt-BR' : lang, { type: 'conjunction' }).format([...new Set(words)]);
// Several books at once, which reads like one: "Ron and Adam", "Dune and Emma".
function together(lang, list, photo = '') {
  const [first] = list;
  if (list.length === 1) return { ...first, ...(photo && { photo }) };
  return {
    ...first, who: named(lang, list.map((h) => say(lang, h.who))), title: named(lang, list.map((h) => short(h.title))), phone: '', plan: null, friend: false,
    stranger: list.some((h) => h.stranger), unknown: list.some((h) => h.unknown), all: list.map((h) => ({ ...keep(h), photo: undefined })), ...(photo && { photo }),
  };
}
const planned = (h) => h.role === 'lender' && h.plan?.how === 'pickup';

// The choice between the two, with buttons.
// Someone they said they don't know: meeting comes first.
export const askHow = (lang, { id, who, title, unknown = false }) => templateReply(unknown ? 'handover_unknown' : 'handover', lang, [say(lang, who), short(title), id]);

function beCareful(lang, group) {
  const list = group.all || [group];
  const some = [list.filter((x) => x.unknown), list.filter((x) => x.stranger)].find((l) => l.length);
  const h = group.all && some ? together(lang, some) : group;
  return h.unknown ? say(lang, "You told me you don't know {name}. If you'd rather not share your address, you can meet instead.", vars(h, lang)) : h.stranger && say(lang, "You and {name} aren't friends on Shelf, only in a group together. If you'd rather not share your address, you can meet instead.", vars(h, lang));
}

const gotPhoto = (lang) => say(lang, "Got your photo. I'll send it along.");

function askText(lang, state, h, how, first = '') {
  const v = vars(h, lang);
  const question = how === 'pickup'
    ? [say(lang, "Where can {name} pick up {title}? Tell me all they need: the address, where you'll leave it, and the door code if there is one. You'll see the message before I send it.", v),
      beCareful(lang, h)]
    : [say(lang, "What time and place suit you? For example: Sunday at 6, at the café on the corner. I'll pass it on to {name}.", v),
      h.phone && say(lang, 'You can also reach {name} at {phone}.', { ...v, phone: h.phone })];
  return out(state, { step: 'text', how, save: how === 'pickup' ? 'new' : '', ...keep(h) }, [first || (h.photo && gotPhoto(lang)), ...question].filter(Boolean).join('\n\n'));
}

// Where the book can be picked up: the place they used last time, else he asks. Friends mostly
// know where they live, so for them a yes is enough, but friends on Shelf aren't always friends
// in real life, so he asks (Shimon, December 2026). Anything they write is added to it (`home`).
function askWhere(lang, state, h) {
  if (h.place) return preview(lang, state, h, 'pickup', h.place, 'last');
  if (!h.friend) return askText(lang, state, h, 'pickup');
  return askHome(lang, state, { ...keep(h), text: say(lang, 'At my place.') });
}
const askHome = (lang, state, h) => out(state, { ...h, step: 'confirm', how: 'pickup', save: '', home: true },
  [h.photo && gotPhoto(lang), say(lang, "Does {name} know where you live? If yes, I'll say {title} is ready to pick up at your place. If not, write the address. You can also add a door code or where you'll leave it, and you'll see the message before I send it.", vars(h, lang))].filter(Boolean).join('\n\n'));

// save: 'new' remembers this place for their next book, 'last' is the one remembered already
function preview(lang, state, h, how, text, save = '') {
  const v = vars(h, lang);
  const after = how !== 'pickup' ? ''
    : h.all ? say(lang, save === 'new' ? "Only they get it, and I'll remember it for next time. Ask me to forget it any time." : "Only they get it, and I'll delete my copy once they have the books.")
    : save === 'new' ? say(lang, "Only {name} gets it, and I'll remember it for next time. Ask me to forget it any time.", v)
      : save === 'last' ? say(lang, "It's the place you used last time, and only {name} gets it.", v)
        : say(lang, "Only {name} gets it, and I'll delete my copy once they have the book.", v);
  return out(state, { step: 'confirm', how, text, save, ...keep(h) }, [
    say(lang, 'Shall I send this to {name}, about {title}?', v),
    text,
    h.photo && say(lang, '📷 With your photo.'),
    save === 'last' && beCareful(lang, h),
    [after, say(lang, 'Reply yes or no.')].filter(Boolean).join(' '),
  ].filter(Boolean).join('\n\n'));
}

// They have the address already: only the photo, with what was written under it.
function previewPhoto(lang, state, h, note = '') {
  const v = vars(h, lang);
  return out(state, { step: 'confirm', how: 'photo', text: note, save: '', ...keep(h) }, [
    say(lang, 'Shall I send your photo to {name}, to show where to find {title}? I already told them where to come.', v),
    note,
    say(lang, h.all ? 'Reply yes, no, or just one name.' : 'Reply yes or no.'),
  ].filter(Boolean).join('\n\n'));
}

async function showPlan(lang, state, h, deps) {
  const { plan } = h;
  const v = vars(h, lang);
  const values = [say(lang, h.who), short(h.title), plan.text, h.id];
  if (h.role === 'borrower' && plan.how === 'pickup') {
    const image = plan.photo && await deps.photoLink(plan.photo);
    return out(state, null, templateReply('handover_pickup', lang, values), ...(image ? [{ text: say(lang, '📷 This is where it is.'), image }] : []));
  }
  if (plan.how === 'meet' && plan.by !== h.role && !plan.agreed) return out(state, null, templateReply('handover_meet', lang, values));
  if (plan.how === 'meet' && plan.agreed) return out(state, null, say(lang, "You're meeting {name} about {title}: {text}", { ...v, text: plan.text }));
  return out(state, null, say(lang, 'You told {name} this about {title}: {text}', { ...v, text: plan.text }));
}

const failed = (lang, state, e) => {
  console.error('agent handover', e.message);
  return out(state, null, [403, 404, 409].includes(e.status) ? say(lang, 'That has already changed, so I left it alone.')
    : e.status === 429 ? say(lang, "You two have gone back and forth a lot, so it's best to talk to each other directly.")
      : say(lang, "Sorry, that didn't work. Try again in a minute."));
};

// The book changed hands, said by either of them: it's marked as lent.
async function handedOver(user, h, deps, state) {
  const { lang } = user;
  await deps.pickedUp(user, h.id);
  return out(state, null, h.role === 'borrower' ? say(lang, '✓ Enjoy {title}! I told {name} you have it.', vars(h, lang))
    : warm(lang, say(lang, '✓ "{title}" is marked as lent to {name}.', vars(h, lang)), 'lend'));
}

export const dayName = (lang, date) => new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : lang, { weekday: 'long', timeZone: 'UTC' }).format(new Date(date));
async function notYet(user, h, deps, state) {
  const { until } = await deps.arrange(user, h.id, 'not_yet') || {};
  if (h.role === 'borrower' && until) return out(state, null, say(user.lang, 'No problem. {title} stays reserved for you until {day}. Tell me when you have it.', { ...vars(h, user.lang), day: dayName(user.lang, until) }));
  return out(state, null, h.role === 'borrower' ? say(user.lang, "No problem. Tell me when you have {title}, and I'll let {name} know.", vars(h, user.lang))
    : say(user.lang, "No problem. Tell me once {name} has {title}, and I'll mark it as lent.", vars(h, user.lang)));
}

// "I picked up the book", from the borrower, in their own words.
export async function gotBook(user, asked, deps, state) {
  let open = (await deps.openHandovers(user)).filter((h) => h.role === 'borrower');
  if (asked.person) open = open.filter((h) => sameName(asked.person, h.who));
  if (asked.title) open = byTitle(asked.title, open);
  if (!open.length) return null;
  return open.length === 1 ? withOne(user.lang, state, open[0], 'got', '') : pickOne(user.lang, state, open, 'got');
}

// A courier instead of coming for it: the lender hears about it and books it, because Dewey
// can't yet.
async function courier(user, h, deps, state) {
  const { lang } = user;
  if (h.role !== 'borrower' || h.plan?.how !== 'pickup') return out(state, null, say(lang, "That's already been taken care of."));
  await deps.arrange(user, h.id, 'courier');
  const place = await showPlan(lang, state, h, deps);
  return { ...place, replies: [
    say(lang, "I told {name} you'd like a courier for {title}. You'll hear from {name} about the time and the price before anything is booked. You can still come for it yourself:", vars(h, lang)),
    ...place.replies,
  ] };
}
const cancel = (user, h, deps, state) => startTask(user, { kind: 'cancel_request', title: h.title, person: h.who }, deps, state);

// The request that ended is sent once more, as a new one.
async function askAgain(user, h, deps, state) {
  const { lang } = user;
  const option = { book_id: h.book_id, title: h.title, owner: h.who, source: 'friend' };
  try {
    await deps.requestBorrow(user, option);
    return out(state, null, warm(lang, say(lang, "✓ Asked {owner} for {title}. They'll say yes or no, and you'll hear back.", { owner: say(lang, h.who), title: short(h.title) }), 'asked'));
  } catch (e) {
    if (mustShare(e)) return { kind: 'share_first', photo_tip: true, state: holdRequest(state, option, (deps.now?.() || new Date()).getTime()), replies: [yourTurn(lang, option)] };
    console.error('agent ask again', e.message);
    return out(state, null, say(lang, "Sorry, I couldn't send that: {error}", { error: e.message }));
  }
}

// A tap on one of the buttons.
export async function handleHandButton(user, { act, id }, deps, state) {
  const { lang } = user;
  const h = (await deps.openHandovers(user)).find((r) => r.id === id);
  // It ended because nobody picked the book up, but they have it, or want it after all.
  const ended = !h && ['got', 'again'].includes(act) && await deps.expired?.(user, id);
  if (ended && act === 'got') return handedOver(user, ended, deps, state).catch((e) => failed(lang, state, e));
  if (ended?.role === 'borrower') return askAgain(user, ended, deps, state);
  if (act === 'again') return out(state, null, say(lang, "That's already been taken care of."));
  if (!h || (act === 'pickup' && h.role !== 'lender')) return out(state, null, say(lang, "That's already been taken care of."));
  if (act === 'pickup') return askWhere(lang, state, h);
  if (act === 'meet' || act === 'other') return askText(lang, state, h, 'meet');
  if (act === 'where') return h.plan ? showPlan(lang, state, h, deps) : askText(lang, state, h, 'meet', say(lang, "{name} hasn't told me yet how you'll get {title}.", vars(h, lang)));
  try {
    if (act === 'courier') return await courier(user, h, deps, state);
    if (act === 'cancel') return await cancel(user, h, deps, state);
    if (act === 'got') return await handedOver(user, h, deps, state);
    if (act === 'notyet') return await notYet(user, h, deps, state);
    await deps.arrange(user, id, 'agree');
  } catch (e) {
    return failed(lang, state, e);
  }
  return out(state, null, [
    say(lang, '✓ I told {name} that works: {text}', { ...vars(h, lang), text: h.plan.text }),
    h.role === 'lender' && say(lang, "Once you've given them the book, tell me and I'll mark it as lent."),
  ].filter(Boolean).join('\n\n'));
}

// In their own words: { how: 'pickup' | 'meet' | '', details, title, person }. Null when there's
// no approved request it could be about.
export async function startHandover(user, asked, deps, state) {
  const { lang } = user;
  let open = await deps.openHandovers(user);
  // Never someone else's request when they named a person: this can be an address.
  if (asked.person) open = open.filter((h) => sameName(asked.person, h.who));
  if (asked.title && byTitle(asked.title, open).length) open = byTitle(asked.title, open);
  const waiting = open.filter((h) => h.role === 'lender');
  if (asked.all && waiting.length > 1) return withAll(lang, state, waiting, 'pickup', HERE.test(asked.details) ? '' : planText(asked.details));
  if (asked.how === 'pickup' && asked.details && open.some((h) => h.role === 'lender')) open = open.filter((h) => h.role === 'lender');
  if (!open.length) return null;
  const { how = '' } = asked;
  const details = HERE.test(asked.details || '') ? '' : asked.details || '';
  if (open.length === 1) return withOne(lang, state, open[0], how, planText(details), deps);
  // What just happened is what they mean: the request they said yes to today, not one from last
  // week. The question names the book, and they can still pick another.
  open.sort((a, b) => new Date(b.at) - new Date(a.at));
  const today = open.filter((h) => Date.now() - new Date(h.at) < 24 * HOUR);
  if (today.length === 1 && !details) {
    if (how || today[0].role === 'borrower') return withOne(lang, state, today[0], how, '', deps);
    return out(state, { step: 'how', list: open.slice(0, PAGE).map(keep) }, templateReply('handover_latest', lang, [say(lang, today[0].who), short(today[0].title), today[0].id]));
  }
  return pickOne(lang, state, open, how, details);
}

// "Remind Adam to pick it up": the borrower still hasn't. Null when it isn't about that, because
// "remind" is mostly about a book that's late (tasks.js).
export async function remindPickup(user, asked, words, deps, state) {
  const { lang } = user;
  let waiting = (await deps.openHandovers(user)).filter((h) => h.role === 'lender');
  if (asked.person) waiting = waiting.filter((h) => sameName(asked.person, h.who));
  if (asked.title) waiting = byTitle(asked.title, waiting);
  waiting = justNow(waiting, asked, words, state);
  if (!waiting.length) return null;
  if (!PICKUP_WORDS.test(words)) {
    const lent = (await deps.myBooks(user)).filter((b) => b.status === 'checked_out' && (!asked.person || sameName(asked.person, b.who)));
    if (asked.title ? byTitle(asked.title, lent).length : lent.length) return null;
  }
  const ready = waiting.filter(planned);
  if (!ready.length) return waiting.length === 1 ? out(state, null, askHow(lang, waiting[0])) : pickOne(lang, state, waiting);
  if (ready.length === 1 || saysAll(words)) return askRemind(lang, state, together(lang, ready));
  return pickOne(lang, state, ready, 'remind');
}
// "Remind him", right after talking about one of them, is about that one.
function justNow(open, asked, words, state) {
  const last = state.hand_last;
  const h = !asked.person && !asked.title && !saysAll(words) && !/\bbooks\b|(?<!\p{L})ה?ספרים/iu.test(words) && last && Date.now() - last.at < HOUR && open.find((x) => x.id === last.id);
  return h ? [h] : open;
}

// "If he doesn't pick it up, tell him we'll cancel": it happens by itself after three days
// (pickupLimit.ts), and once the book has waited two, they can have the other person told now.
// Null when no book of theirs is waiting to be picked up.
const ONLY_IF = /\b(?:if|unless|warn|tell|until|when|once|by)\b|(?<!\p{L})(?:אם|אלא|עד|להגיד|תגיד|תגידי|להזהיר)(?!\p{L})/iu;
export async function cancelIfNotCollected(user, asked, words, deps, state) {
  const { lang } = user;
  let waiting = (await deps.openHandovers(user)).filter((h) => h.role === 'lender');
  if (asked.person) waiting = waiting.filter((h) => sameName(asked.person, h.who));
  if (asked.title) waiting = byTitle(asked.title, waiting);
  waiting = justNow(waiting, asked, words, state);
  if (!waiting.length) return null;
  if (/^(?:please )?(?:cancel|can you cancel)\b|^(?:תבטל|לבטל|בטל)/iu.test(words.trim()) && !ONLY_IF.test(words) && waiting.length === 1) return startTask(user, { kind: 'decline', title: waiting[0].title, person: waiting[0].who }, deps, state);
  const ready = waiting.filter(planned);
  if (!ready.length) return waiting.length === 1 ? startTask(user, { kind: 'decline', title: waiting[0].title, person: waiting[0].who }, deps, state) : pickOne(lang, state, waiting);
  if (ready.length === 1 || saysAll(words)) return askLastCall(lang, state, ready);
  return pickOne(lang, state, ready, 'last_call');
}
function askLastCall(lang, state, list) {
  const can = list.filter((h) => mayWarn(asRequest(h)));
  const lines = list.filter((h) => !can.includes(h)).map((h) => lastCallLine(lang, h, wasWarned(asRequest(h)) ? 'already' : 'early', keptUntil(asRequest(h))));
  if (!can.length) return out(state, null, lines.join('\n'));
  const h = together(lang, can);
  return out(state, { step: 'warn', how: 'last_call', ...keep(h) }, [...lines,
    `${say(lang, "Shall I tell {name} that the request for {title} will be cancelled tomorrow if I don't hear back?", vars(h, lang))}\n${say(lang, 'Reply yes or no.')}`].join('\n\n'));
}
const asRequest = (h) => ({ status: 'approved', handover: h.plan, handover_checks: h.checks });
function lastCallLine(lang, h, sent, until) {
  const v = vars(h, lang);
  if (sent === 'already') return say(lang, "I've already told {name} that the request for {title} will be cancelled without an answer. You'll hear from me when it is.", v);
  if (sent === 'early' && until) return say(lang, "I'll take care of that. If {name} hasn't picked up {title} or answered by {day}, I'll cancel the request and tell you both.", { ...v, day: dayName(lang, until) });
  if (sent === 'early') return say(lang, "OK, I'll leave it as it is.");
  if (sent === 'later') return say(lang, "Shelf doesn't send reminders on Shabbat or Jewish holidays, so {name} gets it afterwards.", v);
  return sent ? say(lang, "✓ I told {name}. If I don't hear back, I'll cancel the request and tell you both.", v)
    : say(lang, "I can't reach {name} right now, so it's best to ask them yourself.", v);
}
async function sendLastCalls(user, hand, deps, state) {
  const lines = [];
  for (const h of hand.all || [hand]) {
    const { sent, until } = await deps.arrange(user, h.id, 'warn').catch((e) => { console.error('agent last call', e.message); return { sent: false }; });
    lines.push(lastCallLine(user.lang, h, sent, until));
  }
  return out(state, null, lines.join('\n'));
}

const askRemind = (lang, state, h) => out(state, { step: 'remind', how: 'remind', ...keep(h) },
  `${say(lang, 'Remind {name} to pick up {title}?', vars(h, lang))}\n${say(lang, 'Reply yes or no.')}`);

async function sendReminders(user, hand, deps, state) {
  const { lang } = user;
  const lines = [];
  for (const h of hand.all || [hand]) {
    const v = vars(h, lang);
    const { sent } = await deps.remindPickup(user, h.id).catch((e) => { console.error('agent pickup reminder', e.message); return { sent: false }; });
    lines.push(sent === 'later' ? say(lang, "Shelf doesn't send reminders on Shabbat or Jewish holidays, so {name} gets it afterwards.", v)
      : sent === 'already' ? say(lang, '{name} already got a reminder today.', v)
        : sent ? say(lang, '✓ I sent {name} a reminder.', v)
          : say(lang, "I can't reach {name} right now, so it's best to ask them yourself.", v));
  }
  return out(state, null, lines.join('\n'));
}

// The same place for several people.
function withAll(lang, state, list, how, text, photo = '') {
  const h = together(lang, list, photo);
  if (how === 'remind') return askRemind(lang, state, h);
  if (how === 'last_call') return askLastCall(lang, state, list);
  if (photo && list.every(planned)) return previewPhoto(lang, state, h, text);
  if (text) return preview(lang, state, h, 'pickup', text, h.place ? '' : 'new');
  return h.place ? preview(lang, state, h, 'pickup', h.place, 'last') : askText(lang, state, h, 'pickup');
}

// A photo sent while a book of theirs is waiting to be picked up. seen: what the model saw in it,
// or null when he had just asked where the book is. Null when it isn't about that.
export function isSpot(seen, caption, open) {
  const lender = open.filter((h) => h.role === 'lender');
  if (!lender.length) return false;
  if (seen.place || HERE.test(caption) || PICKUP_WORDS.test(caption)) return true;
  // The very book someone is coming for, which is on their shelf already.
  return seen.books.length <= 3 && lender.some((h) => findOnShelf({ title: h.title }, seen.books.filter((b) => b.title)));
}
export async function spotPhoto(user, image, caption, hand, open, deps, state) {
  const { lang } = user;
  const photo = await deps.keepPhoto(user, image);
  if (hand?.photo) await deps.dropPhoto(user, hand.photo).catch((e) => console.error('agent photo', e.message));
  const note = HERE.test(caption) ? '' : planText(caption);
  // He had asked for the place, or shown the message: the photo is added to that.
  if (hand && ['text', 'confirm'].includes(hand.step)) {
    const h = { ...hand, photo };
    const text = planText([hand.step === 'confirm' && hand.text, note].filter(Boolean).join('\n'));
    if (hand.how === 'photo') return previewPhoto(lang, state, h, text);
    if (hand.home && !note) return askHome(lang, state, h);
    return text ? preview(lang, state, h, hand.how, text, hand.save) : askText(lang, state, h, hand.how);
  }
  let list = open.filter((h) => h.role === 'lender' && (!hand?.list || hand.list.some((l) => l.id === h.id)));
  const meant = list.filter((h) => note && note.split(/[^\p{L}'’-]+/u).some((w) => w.length > 1 && sameName(w, h.who)));
  if (meant.length) list = meant;
  if (list.length > 1 && !list.every(planned)) return pickOne(lang, state, list.map((h) => ({ ...h, photo, guess: !hand })), 'pickup', note);
  const guess = !hand;
  if (list.length > 1) return withAll(lang, state, list.map((h) => ({ ...h, guess })), 'pickup', note, photo);
  return withOne(lang, state, { ...list[0], photo, guess }, 'pickup', note, deps);
}
export const wantsSpot = (hand, now = Date.now()) => !!hand && now - hand.at < HOUR && ['text', 'confirm', 'pick', 'how'].includes(hand.step)
  && ['', 'pickup', 'photo', undefined].includes(hand.how) && (hand.role || hand.list?.find((h) => h.role === 'lender')?.role) === 'lender';

function pickOne(lang, state, open, how = '', details = '') {
  const list = open.slice(0, PAGE);
  const several = list.length > 1 && list.every((h) => h.role === 'lender') && ['', 'pickup', 'remind', 'last_call'].includes(how);
  return out(state, { step: 'pick', how, text: planText(details), list: list.map(keep) },
    [say(lang, 'Which one?'), ...list.map((h, i) => `${i + 1}. ${short(h.title)} (${say(lang, h.who)})`), say(lang, several ? 'Reply with a number, or "both" or "all".' : 'Reply with a number.')].join('\n'));
}

async function withOne(lang, state, h, how, text, deps) {
  if (how === 'got') return out(state, { step: 'check', ...keep(h) }, say(lang, 'Shall I tell {name} that you have {title} now? Reply yes or no.', vars(h, lang)));
  if (how === 'last_call') return askLastCall(lang, state, [h]);
  if (how === 'remind') return planned(h) ? askRemind(lang, state, h) : out(state, null, askHow(lang, h));
  if (h.role === 'borrower') {
    if (text) return preview(lang, state, h, 'meet', text);
    if (how !== 'meet' && h.plan) return showPlan(lang, state, h, deps);
    return askText(lang, state, h, 'meet', h.plan ? '' : say(lang, "{name} hasn't told me yet how you'll get {title}.", vars(h, lang)));
  }
  if (h.photo && planned(h)) return previewPhoto(lang, state, h, text);
  // "It's by my door" isn't worth more than a full address they gave before.
  if (text) return preview(lang, state, h, how || 'meet', text, how === 'pickup' && !h.place ? 'new' : '');
  if (how === 'pickup') return askWhere(lang, state, h);
  return how ? askText(lang, state, h, how) : out(state, null, askHow(lang, h));
}

export async function forgetPlace(user, deps, state) {
  await deps.forgetPlace(user);
  return out(state, null, say(user.lang, "✓ I've forgotten your pickup address."));
}

export const nothingToHandOver = (lang, state) => out(state, null, say(lang, "I don't see a book that's waiting to change hands. Once a borrow request gets a yes, I can help you two arrange it."));

// Their answer to what state.hand asked, or null when it's about something else. said: in English
// when it's a yes or a no; written: their own words. elsewhere: it looks like another request.
export function readHand({ said, written, location = null, elsewhere = false }, hand, now = Date.now()) {
  if (!hand || now - hand.at > 24 * HOUR) return null;
  // A number from the list, or the book or the person in words.
  if (hand.step === 'pick' || hand.step === 'how') {
    const named = [byTitle(said, hand.list), hand.list.filter((h) => sameName(said, h.who))].find((l) => l.length === 1);
    const item = (hand.step === 'pick' && hand.list[Number(said.match(/^#?(\d+)[.!]*$/)?.[1]) - 1]) || named?.[0];
    if (item) return { item };
    if (hand.step === 'pick' && ['', 'pickup', 'remind', 'last_call'].includes(hand.how) && (saysAll(said) || saysAll(written)) && hand.list.length > 1 && hand.list.every((h) => h.role === 'lender')) return { all: true };
    if (hand.step === 'how') return said.split(/\s+/).length < 6 && OTHER.test(said) ? { other: true } : null;
    return NO.test(said) ? { no: true } : null;
  }
  if (hand.step === 'last_call') return elsewhere ? null : readLastCall(said, written);
  if (hand.step === 'remind' || hand.step === 'warn') return NO.test(said) ? { no: true } : YES.test(said) ? { yes: true } : null;
  if (hand.step === 'courier') return elsewhere && !COURIER.test(said) ? null : readOffer(said, written);
  // "Are these books to add to your shelf?"
  if (hand.step === 'books') return NO.test(said) ? { no: true } : YES.test(said) ? { add: true } : null;
  if (hand.step === 'check') {
    const short = said.split(/\s+/).length < 12 && !elsewhere;
    if (NOT_YET.test(said) || NOT_YET.test(written) || NO.test(said)) return short ? { notYet: true } : null;
    return short && (YES.test(said) || GOT_IT.test(said)) ? { got: true } : null;
  }
  // Shared because he asked where the book is, so here it is passed on.
  const text = location ? `https://maps.google.com/?q=${location.lat},${location.lng}` : planText(written);
  if (!text) return null;
  // "Shall I send your photo to both of them?" is answered by "it's here" and "both" too.
  if (hand.how === 'photo' && !location && !/^no\b/i.test(said) && (HERE.test(said) || saysAll(said) || saysAll(written))) return { yes: true };
  if (hand.photo && !location && HERE.test(said)) return { again: true };
  if (hand.how === 'photo' && hand.all && !location) {
    const only = hand.all.filter((h) => sameName(said.replace(/^(?:just|only|רק ל?)\s*/i, '').replace(/[.!]+$/, ''), h.who));
    if (only.length === 1) return { item: only[0] };
  }
  if (hand.home && !location) {
    if (KNOWS.test(said) || KNOWS.test(written)) return { yes: true };
    if (KNOWS_NOT.test(said) || KNOWS_NOT.test(written)) return { no: true };
  }
  if (!location && NO.test(said)) return { no: true };
  if (!location && hand.step === 'confirm' && YES.test(said)) return { yes: true };
  return elsewhere || now - hand.at > 2 * HOUR ? null : { text };
}

// The copies that were sent stay with their plans; the draft isn't needed any more.
const drop = async (user, hand, deps) => { if (hand.photo) await deps.dropPhoto(user, hand.photo).catch((e) => console.error('agent photo', e.message)); };

export async function answerHand(user, answer, hand, deps, before) {
  const { lang } = user;
  const state = { ...before, hand: null };
  if (answer.courier || answer.cancel) return handleHandButton(user, { act: answer.courier ? 'courier' : 'cancel', id: hand.id }, deps, state);
  if (answer.got || answer.notYet) {
    try {
      return await (answer.got ? handedOver : notYet)(user, hand, deps, state);
    } catch (e) {
      return failed(lang, state, e);
    }
  }
  if (answer.other) return pickOne(lang, state, hand.list);
  if (answer.item) {
    const now = (await deps.openHandovers(user)).find((r) => r.id === answer.item.id);
    const { photo, guess } = { ...hand, ...answer.item, ...(hand.photo && { photo: hand.photo, guess: hand.guess }) };
    return now ? withOne(lang, state, { ...now, photo, guess }, hand.how === 'photo' ? 'pickup' : hand.how, hand.text, deps) : out(state, null, say(lang, "That's already been taken care of."));
  }
  if (answer.all) {
    const ids = hand.list.map((h) => h.id);
    const now = (await deps.openHandovers(user)).filter((h) => ids.includes(h.id));
    const [{ photo = '', guess = false }] = hand.list;
    return now.length ? withAll(lang, state, now.map((h) => ({ ...h, guess })), hand.how, hand.text, photo) : out(state, null, say(lang, "That's already been taken care of."));
  }
  if (answer.again) return hand.how === 'photo' ? previewPhoto(lang, state, hand, hand.text) : hand.home ? askHome(lang, state, hand) : hand.step === 'confirm' ? preview(lang, state, hand, hand.how, hand.text, hand.save) : askText(lang, state, hand, hand.how);
  if (answer.no && hand.guess) return out(state, { step: 'books', photo: hand.photo }, say(lang, "OK, I haven't sent it. Are these books you'd like me to add to your shelf?"));
  if (answer.no && hand.step === 'books' || answer.no && hand.how === 'photo') {
    await drop(user, hand, deps);
    return out(state, null, say(lang, "OK, I'll leave it as it is."));
  }
  if (hand.step === 'warn' && answer.yes) return sendLastCalls(user, hand, deps, state);
  if (hand.step === 'remind' && answer.yes) return sendReminders(user, hand, deps, state);
  if (answer.no && hand.home) return askText(lang, state, hand, 'pickup');
  if (answer.no) {
    return hand.step === 'confirm'
      ? out(state, { ...hand, step: 'text', text: '', save: hand.how === 'pickup' ? 'new' : '' }, say(lang, "OK, I haven't sent it. What should it say instead?"))
      : out(state, null, say(lang, "OK, I'll leave it as it is."));
  }
  // At the question, more words are added: "oh, and the code is 1234".
  if (answer.text && hand.how === 'photo') return previewPhoto(lang, state, hand, planText([hand.text, answer.text].filter(Boolean).join('\n')));
  if (answer.text) return preview(lang, state, hand, hand.how, planText([hand.step === 'confirm' && hand.text, hand.home ? answer.text.replace(/^(?:yes|yeah|no|nope|כן|לא)[,.!]\s*/i, '') : answer.text].filter(Boolean).join('\n')), hand.save);
  const sent = [];
  const missed = [];
  let error;
  for (const h of hand.all || [hand]) {
    try {
      await deps.arrange(user, h.id, hand.how, hand.text, hand.save === 'new', ...(hand.photo ? [hand.photo] : []));
      sent.push(h);
    } catch (e) {
      error = e;
      missed.push(h);
    }
  }
  if (!sent.length) return failed(lang, state, error);
  await drop(user, hand, deps);
  const v = vars(together(lang, sent), lang);
  if (missed.length) {
    console.error('agent handover', error.message);
    return out(state, null, `${say(lang, '✓ I told {name}.', v)}\n${say(lang, "It didn't reach {name}, so please try that one again.", vars(together(lang, missed), lang))}`);
  }
  if (hand.how === 'photo') return out(state, null, warm(lang, say(lang, "✓ I sent your photo to {name}. You'll hear from me when they have {title}.", v), 'kind'));
  return out(state, null, hand.how === 'pickup'
    ? warm(lang, say(lang, "✓ I told {name} where to pick up {title}. You'll hear from me when they have it.", v), 'kind')
    : say(lang, "✓ I passed it on to {name}. I'll tell you what they say.", v));
}
