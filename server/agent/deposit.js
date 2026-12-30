// Deposits in the chat (functions/shared/deposits.ts has the rules). The buttons on
// Dewey's alerts do most of this (alerts.js); these are the typed versions, for people
// who missed an alert or want another amount:
//
//   lender:   "deposit" or "deposit 100"  approve the waiting request with a deposit
//             "Dana never returned it"    a link to report the book as not returned
//             "it came back damaged"      a link to report that, within a week (damage.ts)
//   borrower: "card"                      a link to the page where they save a card
//
// deps:
//   depositState(user)                  -> { requests: [{ id, name, title }], cards: [{ id, title, amount }], out: [{ id, name, title }], currency,
//                                          damaged: [{ id, name, title }] that can still be reported }
//                                          or null when deposits are off. requests: from people they may not know (howKnown).
//   askDeposit(user, requestId, amount) -> approves with a deposit
//   signInLink(user, next)

import { CURRENCIES, money } from '../shared/deposits.js';
import { say } from './lang.js';

const DEPOSIT = /^(?:yes[\s,]*)?(?:with\s+)?(?:a\s+)?(?:ask\s+for\s+(?:a\s+)?)?(?:deposit|פיקדון|פקדון)(?:\s+(?:of\s+)?[$₪]?\s*(\d+(?:\.\d+)?)\s*[$₪]?)?[.!]*$/i;
const CARD = /^(?:save\s+(?:a\s+|my\s+)?)?(?:card|כרטיס)[.!]*$/i;
const NOT_BACK = /\b(?:never|didn'?t|did\s+not|hasn'?t|has\s+not|wasn'?t)\s+(?:gave|give|given|come|came|been|returned?|bring|brought)\b|לא\s+(?:הוחזר|החזיר|החזירה|חזר)/i;

const numbered = (rows, line) => rows.map((r, i) => `${i + 1}. ${line(r)}`).join('\n');

const DAMAGED = /^(?:(?:it|the\s+book|my\s+book)\s+(?:is|was|came\s+back|got)\s+)?(?:badly\s+|really\s+)?(?:damaged|ruined)[.!]*$|\b(?:came\s+back|returned?\s+(?:it|my\s+book))\s+(?:badly\s+|all\s+)?(?:damaged|ruined|torn)\b|^(?:הספר\s+)?(?:חזר\s+)?(?:פגום|ניזוק|הרוס)[.!]*$/i;

export function readDeposit(text) {
  const t = String(text || '').trim();
  const m = t.match(DEPOSIT);
  if (m) return { kind: 'ask', amount: m[1] ? Number(m[1]) : null };
  if (CARD.test(t)) return { kind: 'card' };
  if (DAMAGED.test(t)) return { kind: 'damaged' };
  if (NOT_BACK.test(t)) return { kind: 'not_back' };
  return null;
}

async function ask(user, request, amount, deps, state, currency) {
  const next = { ...state, deposit_pick: null };
  const sum = amount ?? CURRENCIES[currency].suggested / 100;
  try {
    await deps.askDeposit(user, request.id, sum);
  } catch (e) {
    return { state: next, replies: [say(user.lang, "Sorry, I couldn't do that: {error}", { error: e.message })] };
  }
  return { state: next, replies: [say(user.lang, "✓ I asked {name} to save a card for a {amount} deposit on {title}. I'll tell you when it's ready, so hold on to the book until then.", { name: request.name, title: request.title, amount: money(Math.round(sum * 100), currency) })] };
}

// Returns null when the message isn't about a deposit, so the usual conversation goes on.
export async function handleDeposit(user, text, deps, state) {
  const pick = state.deposit_pick;
  const n = pick && String(text).trim().match(/^#?(\d+)[.!]*$/);
  const said = n ? null : readDeposit(text);
  if (!n && !said) return null;
  const now = await deps.depositState(user);
  if (!now) return null;

  if (n) {
    const request = now.requests.find((r) => r.id === pick.ids[Number(n[1]) - 1]);
    return request ? ask(user, request, pick.amount, deps, state, now.currency) : null;
  }
  const next = { ...state, deposit_pick: null };

  if (said.kind === 'ask' && now.requests.length === 1) return ask(user, now.requests[0], said.amount, deps, state, now.currency);
  if (said.kind === 'ask' && now.requests.length > 1) {
    const shown = now.requests.slice(0, 9);
    return {
      state: { ...state, offer: null, deposit_pick: { ids: shown.map((r) => r.id), amount: said.amount } },
      replies: [[say(user.lang, 'Which request?'), numbered(shown, (r) => `${r.name}, ${r.title}`), say(user.lang, 'Reply with a number.')].join('\n')],
    };
  }
  if (said.kind === 'damaged') {
    if (!now.damaged?.length) return null;
    const links = await Promise.all(now.damaged.slice(0, 3).map(async (d) => `${d.title} (${d.name}): ${await deps.signInLink(user, `/deposit/${d.id}`)}`));
    return { state: next, replies: [[say(user.lang, "Sorry to hear that. You can report it here (the link signs you in, so don't share it):"), ...links].join('\n')] };
  }
  if (said.kind === 'not_back') {
    if (!now.out.length) return null;
    const links = await Promise.all(now.out.slice(0, 3).map(async (d) => `${d.title} (${d.name}): ${await deps.signInLink(user, `/deposit/${d.id}`)}`));
    return { state: next, replies: [[say(user.lang, "Sorry to hear that. You can report it here (the link signs you in, so don't share it):"), ...links].join('\n')] };
  }
  if (now.cards.length) {
    const links = await Promise.all(now.cards.slice(0, 3).map(async (d) => `${d.title}, ${d.amount}: ${await deps.signInLink(user, `/deposit/${d.id}`)}`));
    return { state: next, replies: [[say(user.lang, "Save your card here (the link signs you in, so don't share it):"), ...links, say(user.lang, 'Nothing is charged unless the book never comes back.')].join('\n')] };
  }
  return { state: next, replies: [say(user.lang, 'No deposits are waiting for you right now. When someone who isn\'t your friend asks for one of your books, reply "deposit" and I\'ll ask them to save a card first.')] };
}
