import { normEmail } from "./groups.js";
const DAY = 24 * 60 * 60 * 1e3;
const FIRST_AFTER_DAYS = 3;
const AGAIN_AFTER_DAYS = 7;
const MOST_REMINDERS = 2;
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);
const daysSince = (date, now) => dayNumber(now) - dayNumber(date);
const old = (r, now) => daysSince(r.created_date, now) >= FIRST_AFTER_DAYS;
const due = (r, now) => old(r, now) && (r.reminders || 0) < MOST_REMINDERS && (!r.reminded_at || daysSince(r.reminded_at, now) >= AGAIN_AFTER_DAYS);
function remindersDue(pending, bookOf, now = /* @__PURE__ */ new Date()) {
  const byLender = /* @__PURE__ */ new Map();
  for (const r of pending) {
    const book = bookOf(r.book_id);
    const lender = normEmail(r.owner_email || book?.owner_email);
    if (!lender || book?.status !== "available") continue;
    byLender.set(lender, [...byLender.get(lender) || [], r]);
  }
  for (const [lender, requests] of byLender) {
    const quiet = requests.some((r) => r.reminded_at && daysSince(r.reminded_at, now) < FIRST_AFTER_DAYS);
    if (quiet || !requests.some((r) => due(r, now))) byLender.delete(lender);
    else byLender.set(lender, requests.filter((r) => old(r, now)).sort((a, b) => new Date(a.created_date).getTime() - new Date(b.created_date).getTime()));
  }
  return byLender;
}
function dueDateNow(request, now = /* @__PURE__ */ new Date()) {
  const wanted = request.due_date ? String(request.due_date).slice(0, 10) : null;
  const today = now.toISOString().slice(0, 10);
  if (!wanted || wanted >= today) return wanted;
  const asked = String(request.requested_date || request.created_date).slice(0, 10);
  const days = Math.max(1, Math.round((Date.parse(wanted) - Date.parse(asked)) / DAY));
  return new Date(Date.parse(today) + days * DAY).toISOString().slice(0, 10);
}
export {
  AGAIN_AFTER_DAYS,
  FIRST_AFTER_DAYS,
  MOST_REMINDERS,
  dueDateNow,
  remindersDue
};
