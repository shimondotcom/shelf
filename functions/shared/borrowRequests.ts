// Borrow requests nobody has answered: when to remind the lender, when the request ends, and the
// due date of an answer that comes late. Used by sendRequestReminders and respondLendingRequest.
import { normEmail } from "./groups.ts";

const DAY = 24 * 60 * 60 * 1000;
// The lender is reminded after 3 days. On the 6th they hear that the request will be cancelled,
// and on the 7th, still without an answer, it is (Shimon, January 2027).
// Kept on the request (in extra): reminders, how many went out, and reminded_at; warned_at;
// warn_tried, the first day the warning couldn't be sent; unanswered, when it was cancelled.
export const FIRST_AFTER_DAYS = 3;
const WARN_AFTER_DAYS = 6;
export const CLOSE_AFTER_DAYS = 7;
const WARNED_FOR_DAYS = 5; // later than that (the book was lent out meanwhile), they're warned again
const UNWARNED_DAYS = 3; // the warning couldn't be sent at all
const QUIET_DAYS = 2; // between any message and the warning
// Someone holding the book already, who scanned its sticker, would be left with a book and no
// request, so those never end by themselves: one more reminder a week later instead.
const AGAIN_AFTER_DAYS = 7;

// Whole days by the calendar (UTC): the job never runs at exactly the same second.
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);
const daysSince = (date, now) => dayNumber(now) - dayNumber(date);
const age = (r, now) => daysSince(r.created_date, now);
const old = (r, now) => age(r, now) >= FIRST_AFTER_DAYS;
const ends = (r, now, days) => !r.in_hand && age(r, now) >= days;
const warned = (r, now) => !!r.warned_at && daysSince(r.warned_at, now) <= WARNED_FOR_DAYS;
const tried = (r, now) => !!r.warn_tried && daysSince(r.warn_tried, now) <= UNWARNED_DAYS + WARNED_FOR_DAYS;
const due = (r, now) => old(r, now) && (r.in_hand
  ? (r.reminders || 0) < 2 && (!r.reminded_at || daysSince(r.reminded_at, now) >= AGAIN_AFTER_DAYS)
  : !ends(r, now, WARN_AFTER_DAYS) && !r.reminders);

// Whether it ends today: a week old, and its lender was warned on an earlier day.
export const endsToday = (r, now = new Date()) => r.status === "pending" && ends(r, now, CLOSE_AFTER_DAYS) &&
  (warned(r, now) ? daysSince(r.warned_at, now) >= 1 : tried(r, now) && daysSince(r.warn_tried, now) >= UNWARNED_DAYS);

// What to keep when the warning couldn't be sent: the first day it was tried.
export const triedNow = (r, now = new Date()) => (tried(r, now) ? r.warn_tried : now.toISOString());

// Who to write to today, and about what: Map of lender's email -> { last, requests }, oldest first.
// last: it's the warning. pending: requests with status "pending"; bookOf(id) -> the book, or
// undefined when it's gone. One message covers everything waiting, or everything about to end, and
// nobody is reminded within FIRST_AFTER_DAYS of another message.
export function messagesDue(pending, bookOf, now = new Date()) {
  const byLender = new Map();
  for (const r of pending) {
    const book = bookOf(r.book_id);
    const lender = normEmail(r.owner_email || book?.owner_email);
    // A book that is lent out or gone can't be lent now, so there's nothing to ask.
    if (!lender || book?.status !== "available") continue;
    byLender.set(lender, [...(byLender.get(lender) || []), r]);
  }
  for (const [lender, requests] of byLender) {
    const quiet = (days) => requests.some((r) => [r.reminded_at, r.warned_at].some((at) => at && daysSince(at, now) < days));
    const ending = requests.filter((r) => ends(r, now, WARN_AFTER_DAYS) && !warned(r, now));
    const last = ending.length > 0;
    if (last ? quiet(QUIET_DAYS) : quiet(FIRST_AFTER_DAYS) || !requests.some((r) => due(r, now))) byLender.delete(lender);
    else byLender.set(lender, { last, requests: (last ? ending : requests.filter((r) => old(r, now))).sort((a, b) => new Date(a.created_date).getTime() - new Date(b.created_date).getTime()) });
  }
  return byLender;
}

// Owners who let a request end like this lately: Dewey doesn't suggest their books (suggestable).
const SILENT_DAYS = 30;
export const leftUnanswered = (r, now = new Date()) => r.status === "cancelled" && !!r.unanswered && daysSince(r.unanswered, now) < SILENT_DAYS;

// The day the book is due if it's lent now. When the day the borrower asked for has passed,
// they get as many days as they wanted, so that a late yes doesn't start an overdue loan.
export function dueDateNow(request, now = new Date()) {
  const wanted = request.due_date ? String(request.due_date).slice(0, 10) : null;
  const today = now.toISOString().slice(0, 10);
  if (!wanted || wanted >= today) return wanted;
  const asked = String(request.requested_date || request.created_date).slice(0, 10);
  const days = Math.max(1, Math.round((Date.parse(wanted) - Date.parse(asked)) / DAY));
  return new Date(Date.parse(today) + days * DAY).toISOString().slice(0, 10);
}
