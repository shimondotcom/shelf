// "Do you know Sam?", asked when someone says yes to a borrow request from a person who became
// their friend only by using their invite link (howKnown in functions/shared/deposits.ts). It's
// asked once per person. After a no, they can ask for a deposit, as with someone who isn't a
// friend. A reader nearby (functions/shared/nearby.ts) is asked for a deposit unless the lender says to lend
// without one. The borrower must never hear the answer, so it's recorded without the names.
//
// deps (taskDeps.js):
//   asker(user, id) -> { id, title, who, known } for a request still waiting for a yes, else null
//   askUsualDeposit(user, id) -> { amount: "$20", ready, lent }, sayKnown(user, id, knows), doTask(user, 'approve', { book })
import { templateReply } from '../shared/whatsappTemplates.js';
import { say } from './lang.js';
import { warm } from './cheer.js';
import { askHow } from './handover.js';
import { cardReady } from './deposit.js';
import { NO, YES } from './tasks.js';

const HOUR = 3600000;
// In their own words, or in English for the languages in words.js.
const KNOW = /^(?:(?:yes|yeah|yep|sure|of course|כן|בטח)[\s,.!]+)?(?:i (?:do|know (?:him|her|them))|we know each other|(?:אני |אנחנו )?(?:מכיר|מכירה|מכירים))[\s.!]*$/i;
const DONT = /^(?:(?:no|nope|לא)[\s,.!]+)?(?:i (?:don'?t|do not)(?: know (?:him|her|them))?|not really|never met|(?:אני )?לא (?:מכיר|מכירה|מכירים|ממש))[\s.!]*$/i;
const ANYWAY = /^(?:lend (?:it )?(?:anyway|without(?: one| a deposit)?)|(?:approve|yes)?,? ?(?:anyway|without(?: one| a deposit)?)|no deposit|(?:בלי|ללא) (?:פיקדון|פקדון))[\s.!]*$/i;

// "know:yes:<request id>", and Approve on a request Dewey has to ask about -> { act, id }
export function knowButton(payload) {
  const m = String(payload || '').match(/^know:(yes|no|anyway):([\w-]+)$/) || String(payload || '').match(/^lend:(approve):([\w-]+)$/);
  return m ? { act: m[1], id: m[2] } : null;
}

const short = (t) => String(t).split(':')[0].trim();
const out = (state, know, ...replies) => ({
  kind: 'task', words: '[do you know them]',
  // Whatever he asked before is dropped, so a "yes" can only answer this.
  state: { ...state, know: know && { ...know, at: Date.now() }, hand: null, task: null, offer: null, browse: null, naming_group: false, awaiting_title: false, reading: null, area_ask: null, isbn_ask: null, feedback: false, forget: false },
  replies,
});

const ask = (lang, state, a) => out(state, { step: 'ask', id: a.id }, templateReply('know_them', lang, [say(lang, a.who), a.id]));
const choices = (lang, state, a) => out(state, { step: 'choose', id: a.id }, templateReply('lend_unknown', lang, [say(lang, a.who), short(a.title), a.id]));

const nearby = (lang, state, a) => out(state, { step: 'nearby', id: a.id }, templateReply('lend_nearby', lang, [say(lang, a.who), short(a.title), a.id]));

// What to ask before this request gets a yes, or null when there's nothing to ask.
export async function firstAsk(user, id, deps, state) {
  const a = deps.asker ? await deps.asker(user, id) : null;
  return a?.known === 'unsure' ? ask(user.lang, state, a) : a?.known === 'unknown' ? choices(user.lang, state, a) : a?.known === 'nearby' ? nearby(user.lang, state, a) : null;
}

// A tap on one of the buttons.
export async function handleKnowButton(user, { act, id }, deps, state) {
  const { lang } = user;
  try {
    const a = await deps.asker(user, id);
    if (!a) return out(state, null, say(lang, "That's already been taken care of."));
    if (act === 'no') {
      await deps.sayKnown(user, id, false);
      return choices(lang, state, a);
    }
    if (act === 'deposit') {
      const { amount, ready, lent } = await deps.askUsualDeposit(user, id);
      if (lent) return out(state, null, warm(lang, say(lang, '✓ "{title}" is marked as lent to {name}.', { name: a.who, title: a.title }), 'lend'));
      if (ready) return out(state, null, cardReady(lang, a.who, amount), askHow(lang, { ...a, unknown: true }));
      return out(state, null, say(lang, "✓ I asked {name} to save a card for a {amount} deposit on {title}. I'll tell you when it's ready, so hold on to the book until then.", { name: say(lang, a.who), title: short(a.title), amount }));
    }
    if (act === 'yes') await deps.sayKnown(user, id, true);
    if (act === 'approve') {
      const first = await firstAsk(user, id, deps, state);
      if (first) return first;
    }
    const done = await deps.doTask(user, 'approve', { book: { request_id: id } });
    if (done?.lent) return out(state, null, warm(lang, say(lang, '✓ "{title}" is marked as lent to {name}.', { name: a.who, title: a.title }), 'lend'));
    return out(state, null, askHow(lang, { ...a, unknown: act === 'anyway' }));
  } catch (e) {
    console.error('agent know', act, e.message);
    return out(state, null, [403, 404, 409].includes(e.status) ? say(lang, 'That has already changed, so I left it alone.') : say(lang, "Sorry, that didn't work. Try again in a minute."));
  }
}

// Their answer in words to what state.know asked -> { act }, or null when it's about something else.
export function readKnow(said, know, now = Date.now()) {
  if (!know || now - know.at > 24 * HOUR) return null;
  if (know.step === 'nearby') return ANYWAY.test(said) ? { act: 'anyway' } : YES.test(said) ? { act: 'deposit' } : null;
  if (know.step === 'choose') return ANYWAY.test(said) ? { act: 'anyway' } : null;
  return DONT.test(said) || NO.test(said) ? { act: 'no' } : KNOW.test(said) || YES.test(said) ? { act: 'yes' } : null;
}

export const answerKnow = (user, { act }, know, deps, state) => handleKnowButton(user, { act, id: know.id }, deps, state);
