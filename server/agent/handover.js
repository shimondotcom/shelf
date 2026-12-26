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
//   arrange(user, id, action, text, remember), pickedUp(user, id), forgetPlace(user)
import { planText } from '../shared/handover.js';
import { templateReply } from '../shared/whatsappTemplates.js';
import { say } from './lang.js';
import { warm } from './cheer.js';
import { NO, YES, byTitle, sameName } from './tasks.js';

const HOUR = 3600000;
const PAGE = 9;
// To "do you have it yet?"
const NOT_YET = /^(?:(?:no|nope|לא),? ?)?(?:not yet|עוד לא|עדיין לא|todavía no|aún no|pas encore|noch nicht|ainda não|ليس بعد|لسه|अभी नहीं|还没)|^(?:no|nope|לא)(?=[\s,.!]|$)|^(?:sorry,? )?(?:i )?(?:have ?n['’]?t|did ?n['’]?t|have not|did not)(?=[\s,.!]|$)/i;
const GOT_IT = /^(?:yes|yeah|yep|yup|done|i did|i do|(?:he|she|they) (?:did|does|do)|כן)(?=[\s,.!]|$)/i;
// To "does she know where you live?", with what follows a plain yes or no left out.
const KNOWS = /^(?:yes|yeah|yep|yup|כן)[\s,.!]+(?:(?:he|she|they) (?:do|does|knows?)(?: where(?: i live)?)?|of course|sure|יודעת?|יודעים|בטח)[\s.!]*$|^(?:he|she|they) (?:do|does|knows?)(?: where i live)?[\s.!]*$/i;
const KNOWS_NOT = /^(?:(?:no|nope|לא)[\s,.!]+)?(?:(?:he|she|they) (?:do ?n['’]?t|does ?n['’]?t|do not|does not)(?: know)?(?: where(?: i live)?)?|(?:i )?do ?n['’]?t think so|not sure|לא יודעת?|לא יודעים|לא בטוחה?)[\s.!]*$/i;
const OTHER = /\b(?:other|another|different|wrong)\b|אחר|השני/i;

// "hand:pickup:<request id>" -> { act, id }
export function handButton(payload) {
  const m = String(payload || '').match(/^hand:(pickup|meet|where|ok|other|got|notyet):([\w-]+)$/);
  return m ? { act: m[1], id: m[2] } : null;
}

const short = (t) => String(t).split(':')[0].trim();
const out = (state, hand, ...replies) => ({
  kind: 'handover', hush: true, words: '[handover]',
  // Whatever he asked before is dropped, so a later "yes" can't set it off.
  state: { ...state, hand: hand && { ...hand, at: Date.now() }, task: null, offer: null, browse: null, naming_group: false, awaiting_title: false, reading: null, area_ask: null, isbn_ask: null, feedback: false, forget: false },
  replies,
});
const vars = (h, lang) => ({ title: short(h.title), name: say(lang, h.who) });
const keep = ({ id, role, title, who, phone, stranger, unknown }) => ({ id, role, title, who, phone, stranger, unknown });

// The choice between the two, with buttons.
// Someone they said they don't know: meeting comes first.
export const askHow = (lang, { id, who, title, unknown = false }) => templateReply(unknown ? 'handover_unknown' : 'handover', lang, [say(lang, who), short(title), id]);

const beCareful = (lang, h) => (h.unknown ? say(lang, "You told me you don't know {name}. If you'd rather not share your address, you can meet instead.", vars(h, lang)) : h.stranger && say(lang, "You and {name} aren't friends on Shelf, only in a group together. If you'd rather not share your address, you can meet instead.", vars(h, lang)));

function askText(lang, state, h, how, first = '') {
  const v = vars(h, lang);
  const question = how === 'pickup'
    ? [say(lang, "Where can {name} pick up {title}? Tell me all they need: the address, where you'll leave it, and the door code if there is one. You'll see the message before I send it.", v),
      beCareful(lang, h)]
    : [say(lang, "What time and place suit you? For example: Sunday at 6, at the café on the corner. I'll pass it on to {name}.", v),
      h.phone && say(lang, 'You can also reach {name} at {phone}.', { ...v, phone: h.phone })];
  return out(state, { step: 'text', how, save: how === 'pickup' ? 'new' : '', ...keep(h) }, [first, ...question].filter(Boolean).join('\n\n'));
}

// Where the book can be picked up: the place they used last time, else he asks. Friends mostly
// know where they live, so for them a yes is enough, but friends on Shelf aren't always friends
// in real life, so he asks (Shimon, December 2026). Anything they write is added to it (`home`).
function askWhere(lang, state, h) {
  if (h.place) return preview(lang, state, h, 'pickup', h.place, 'last');
  if (!h.friend) return askText(lang, state, h, 'pickup');
  return out(state, { step: 'confirm', how: 'pickup', text: say(lang, 'At my place.'), save: '', home: true, ...keep(h) },
    say(lang, "Does {name} know where you live? If yes, I'll say {title} is ready to pick up at your place. If not, write the address. You can also add a door code or where you'll leave it, and you'll see the message before I send it.", vars(h, lang)));
}

// save: 'new' remembers this place for their next book, 'last' is the one remembered already
function preview(lang, state, h, how, text, save = '') {
  const v = vars(h, lang);
  const after = how !== 'pickup' ? ''
    : save === 'new' ? say(lang, "Only {name} gets it, and I'll remember it for next time. Ask me to forget it any time.", v)
      : save === 'last' ? say(lang, "It's the place you used last time, and only {name} gets it.", v)
        : say(lang, "Only {name} gets it, and I'll delete my copy once they have the book.", v);
  return out(state, { step: 'confirm', how, text, save, ...keep(h) }, [
    say(lang, 'Shall I send this to {name}, about {title}?', v),
    text,
    save === 'last' && beCareful(lang, h),
    [after, say(lang, 'Reply yes or no.')].filter(Boolean).join(' '),
  ].filter(Boolean).join('\n\n'));
}

function showPlan(lang, state, h) {
  const { plan } = h;
  const v = vars(h, lang);
  const values = [say(lang, h.who), short(h.title), plan.text, h.id];
  if (h.role === 'borrower' && plan.how === 'pickup') return out(state, null, templateReply('handover_pickup', lang, values));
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

async function notYet(user, h, deps, state) {
  await deps.arrange(user, h.id, 'not_yet');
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

// A tap on one of the buttons.
export async function handleHandButton(user, { act, id }, deps, state) {
  const { lang } = user;
  const h = (await deps.openHandovers(user)).find((r) => r.id === id);
  if (!h || (act === 'pickup' && h.role !== 'lender')) return out(state, null, say(lang, "That's already been taken care of."));
  if (act === 'pickup') return askWhere(lang, state, h);
  if (act === 'meet' || act === 'other') return askText(lang, state, h, 'meet');
  if (act === 'where') return h.plan ? showPlan(lang, state, h) : askText(lang, state, h, 'meet', say(lang, "{name} hasn't told me yet how you'll get {title}.", vars(h, lang)));
  try {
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
  if (asked.how === 'pickup' && asked.details && open.some((h) => h.role === 'lender')) open = open.filter((h) => h.role === 'lender');
  if (!open.length) return null;
  const { how = '', details = '' } = asked;
  if (open.length === 1) return withOne(lang, state, open[0], how, planText(details));
  // What just happened is what they mean: the request they said yes to today, not one from last
  // week. The question names the book, and they can still pick another.
  open.sort((a, b) => new Date(b.at) - new Date(a.at));
  const today = open.filter((h) => Date.now() - new Date(h.at) < 24 * HOUR);
  if (today.length === 1 && !details) {
    if (how || today[0].role === 'borrower') return withOne(lang, state, today[0], how, '');
    return out(state, { step: 'how', list: open.slice(0, PAGE).map(keep) }, templateReply('handover_latest', lang, [say(lang, today[0].who), short(today[0].title), today[0].id]));
  }
  return pickOne(lang, state, open, how, details);
}

function pickOne(lang, state, open, how = '', details = '') {
  const list = open.slice(0, PAGE);
  return out(state, { step: 'pick', how, text: planText(details), list: list.map(keep) },
    [say(lang, 'Which one?'), ...list.map((h, i) => `${i + 1}. ${short(h.title)} (${say(lang, h.who)})`), say(lang, 'Reply with a number.')].join('\n'));
}

function withOne(lang, state, h, how, text) {
  if (how === 'got') return out(state, { step: 'check', ...keep(h) }, say(lang, 'Shall I tell {name} that you have {title} now? Reply yes or no.', vars(h, lang)));
  if (h.role === 'borrower') {
    if (text) return preview(lang, state, h, 'meet', text);
    if (how !== 'meet' && h.plan) return showPlan(lang, state, h);
    return askText(lang, state, h, 'meet', h.plan ? '' : say(lang, "{name} hasn't told me yet how you'll get {title}.", vars(h, lang)));
  }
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
    if (hand.step === 'how') return said.split(/\s+/).length < 6 && OTHER.test(said) ? { other: true } : null;
    return NO.test(said) ? { no: true } : null;
  }
  if (hand.step === 'check') {
    const short = said.split(/\s+/).length < 12 && !elsewhere;
    if (NOT_YET.test(said) || NOT_YET.test(written) || NO.test(said)) return short ? { notYet: true } : null;
    return short && (YES.test(said) || GOT_IT.test(said)) ? { got: true } : null;
  }
  // Shared because he asked where the book is, so here it is passed on.
  const text = location ? `https://maps.google.com/?q=${location.lat},${location.lng}` : planText(written);
  if (!text) return null;
  if (hand.home && !location) {
    if (KNOWS.test(said) || KNOWS.test(written)) return { yes: true };
    if (KNOWS_NOT.test(said) || KNOWS_NOT.test(written)) return { no: true };
  }
  if (!location && NO.test(said)) return { no: true };
  if (!location && hand.step === 'confirm' && YES.test(said)) return { yes: true };
  return elsewhere || now - hand.at > 2 * HOUR ? null : { text };
}

export async function answerHand(user, answer, hand, deps, before) {
  const { lang } = user;
  const state = { ...before, hand: null };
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
    return now ? withOne(lang, state, now, hand.how, hand.text) : out(state, null, say(lang, "That's already been taken care of."));
  }
  if (answer.no && hand.home) return askText(lang, state, hand, 'pickup');
  if (answer.no) {
    return hand.step === 'confirm'
      ? out(state, { ...hand, step: 'text', text: '', save: hand.how === 'pickup' ? 'new' : '' }, say(lang, "OK, I haven't sent it. What should it say instead?"))
      : out(state, null, say(lang, "OK, I'll leave it as it is."));
  }
  // At the question, more words are added: "oh, and the code is 1234".
  if (answer.text) return preview(lang, state, hand, hand.how, planText([hand.step === 'confirm' && hand.text, hand.home ? answer.text.replace(/^(?:yes|yeah|no|nope|כן|לא)[,.!]\s*/i, '') : answer.text].filter(Boolean).join('\n')), hand.save);
  try {
    await deps.arrange(user, hand.id, hand.how, hand.text, hand.save === 'new');
  } catch (e) {
    return failed(lang, state, e);
  }
  const v = vars(hand, lang);
  return out(state, null, hand.how === 'pickup'
    ? warm(lang, say(lang, "✓ I told {name} where to pick up {title}. You'll hear from me when they have it.", v), 'kind')
    : say(lang, "✓ I passed it on to {name}. I'll tell you what they say.", v));
}
