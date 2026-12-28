// When a book comes back, each of the two people is asked once to rate the other, 1 to 5 stars
// (Shimon, December 2026). Someone who tells Dewey about the return is asked in his answer
// (askNow, server/agent/tasks.js); everyone else by sendRatingAsks.
//
// Only for books returned after RATING_ASKS_SINCE; without it nobody is asked. When each was asked
// is kept on the loan (in extra) as rating_asks = { lender, borrower }.
import { normEmail, publicName } from "./groups.ts";
import { partnerOf } from "./household.ts";
import { reviewAbout, sidesOf } from "./history.ts";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const SETTLED = 30 * MINUTE; // people who rate on the website do it right away
const TOO_OLD_DAYS = 7;
const APART = 20 * 60 * MINUTE; // at most one question a day for each person

export function ratingAsksSince() {
  const since = new Date(Deno.env.get("RATING_ASKS_SINCE") || "");
  return Number.isNaN(since.getTime()) ? null : since;
}

const dayOf = (date) => String(date || "").slice(0, 10);

// Returned loans that are new enough. One lent and returned the same day was most likely a mistake.
export async function freshLoans(entities, query = {}, now = new Date()) {
  const since = ratingAsksSince();
  if (!since || now < since) return [];
  const from = [since.toISOString(), new Date(now.getTime() - TOO_OLD_DAYS * DAY).toISOString()].sort()[1].slice(0, 10);
  return (await entities.LendingHistory.filter({ ...query, returned_date: { $gte: from } }, "-returned_date", 5000))
    .filter((h) => (h.status || "").startsWith("returned") && new Date(h.updated_date) >= since && dayOf(h.checked_out_date) !== dayOf(h.returned_date));
}

// Who hasn't been asked about a loan and hasn't rated: [{ loan, role, me, other }], where role is
// what `me` was in it. Nobody is asked about whoever they share a shelf with.
export async function notAsked(entities, loan) {
  const asks = loan.rating_asks || {};
  if (asks.lender && asks.borrower) return [];
  const sides = await sidesOf(entities, loan);
  if (!sides || await partnerOf(entities, sides.lender.email) === normEmail(sides.borrower.email)) return [];
  const rated = (await entities.Review.filter({ lending_history_id: loan.id })).map(reviewAbout);
  return [["lender", "borrower"], ["borrower", "lender"]]
    .filter(([role, about]) => !asks[role] && !rated.includes(about))
    .map(([role, about]) => ({ loan, role, about, me: normEmail(sides[role].email), other: sides[about] }));
}

export async function markAsked(entities, asks, now = new Date()) {
  for (const { loan, role } of asks) {
    const { rating_asks } = await entities.LendingHistory.get(loan.id);
    await entities.LendingHistory.update(loan.id, { rating_asks: { ...rating_asks, [role]: now.toISOString() } });
  }
}

// What Dewey keeps while he waits for the number (state.rate).
export const waitingFor = ({ loan, about, other }) => ({ loan_id: loan.id, about, who: publicName(other.name, "A member"), title: loan.book_title || "" });

// The question for someone who has just told Dewey that this book is back, or null.
export async function askNow(entities, user, bookId, now = new Date()) {
  const [loan] = await freshLoans(entities, { book_id: bookId }, now);
  const ask = loan && (await notAsked(entities, loan)).find((a) => a.me === normEmail(user.email));
  if (!ask) return null;
  await markAsked(entities, [ask], now);
  return waitingFor(ask);
}

// Whom to ask now, one question each: [{ ...ask, also }]. `also` are other books that came back
// from (or went back to) the same person: one question is enough for them.
export async function asksDue(entities, now = new Date()) {
  const loans = await freshLoans(entities, {}, now);
  const asks = (await Promise.all(loans.map((loan) => notAsked(entities, loan)))).flat();
  const last = new Map();
  for (const loan of loans) {
    if (!loan.rating_asks) continue;
    const sides = await sidesOf(entities, loan);
    for (const [role, at] of Object.entries(loan.rating_asks)) {
      const email = normEmail(sides?.[role]?.email);
      if (email && !(last.get(email) > at)) last.set(email, at);
    }
  }
  const due = new Map();
  for (const ask of asks) {
    if (due.has(ask.me)) {
      const first = due.get(ask.me);
      if (first.role === ask.role && normEmail(first.other.email) === normEmail(ask.other.email)) first.also.push(ask);
      continue;
    }
    if (last.has(ask.me) && now.getTime() - new Date(last.get(ask.me)).getTime() < APART) continue;
    due.set(ask.me, { ...ask, also: [] });
  }
  return [...due.values()].filter(({ loan, also }) => [loan, ...also.map((a) => a.loan)].every((l) => now.getTime() - new Date(l.updated_date).getTime() >= SETTLED));
}
