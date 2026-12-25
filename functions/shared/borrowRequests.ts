// Borrow requests nobody has answered: when to remind the lender, and the due date of an
// answer that comes late. Used by sendRequestReminders and respondLendingRequest.
import { normEmail } from "./groups.ts";

const DAY = 24 * 60 * 60 * 1000;
// A request is reminded about after 3 days, once more a week later, and then left alone.
// Kept on the request (in extra) as reminders, how many went out, and reminded_at.
export const FIRST_AFTER_DAYS = 3;
export const AGAIN_AFTER_DAYS = 7;
export const MOST_REMINDERS = 2;

// Whole days by the calendar (UTC): the job never runs at exactly the same second.
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);
const daysSince = (date, now) => dayNumber(now) - dayNumber(date);
const old = (r, now) => daysSince(r.created_date, now) >= FIRST_AFTER_DAYS;
const due = (r, now) => old(r, now) && (r.reminders || 0) < MOST_REMINDERS && (!r.reminded_at || daysSince(r.reminded_at, now) >= AGAIN_AFTER_DAYS);

// Who to remind today, and about what: Map of lender's email -> their requests, oldest first.
// pending: requests with status "pending"; bookOf(id) -> the book, or undefined when it's gone.
// One message covers everything waiting, and nobody hears twice within FIRST_AFTER_DAYS.
export function remindersDue(pending, bookOf, now = new Date()) {
  const byLender = new Map();
  for (const r of pending) {
    const book = bookOf(r.book_id);
    const lender = normEmail(r.owner_email || book?.owner_email);
    // A book that is lent out or gone can't be lent now, so there's nothing to ask.
    if (!lender || book?.status !== "available") continue;
    byLender.set(lender, [...(byLender.get(lender) || []), r]);
  }
  for (const [lender, requests] of byLender) {
    const quiet = requests.some((r) => r.reminded_at && daysSince(r.reminded_at, now) < FIRST_AFTER_DAYS);
    if (quiet || !requests.some((r) => due(r, now))) byLender.delete(lender);
    else byLender.set(lender, requests.filter((r) => old(r, now)).sort((a, b) => new Date(a.created_date).getTime() - new Date(b.created_date).getTime()));
  }
  return byLender;
}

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
