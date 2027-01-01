import { normEmail } from "./groups.js";
const DAY = 24 * 60 * 60 * 1e3;
const FIRST_AFTER_DAYS = 3;
const WARN_AFTER_DAYS = 6;
const CLOSE_AFTER_DAYS = 7;
const WARNED_FOR_DAYS = 5;
const UNWARNED_DAYS = 3;
const QUIET_DAYS = 2;
const AGAIN_AFTER_DAYS = 7;
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);
const daysSince = (date, now) => dayNumber(now) - dayNumber(date);
const age = (r, now) => daysSince(r.created_date, now);
const old = (r, now) => age(r, now) >= FIRST_AFTER_DAYS;
const ends = (r, now, days) => !r.in_hand && age(r, now) >= days;
const warned = (r, now) => !!r.warned_at && daysSince(r.warned_at, now) <= WARNED_FOR_DAYS;
const tried = (r, now) => !!r.warn_tried && daysSince(r.warn_tried, now) <= UNWARNED_DAYS + WARNED_FOR_DAYS;
const due = (r, now) => old(r, now) && (r.in_hand ? (r.reminders || 0) < 2 && (!r.reminded_at || daysSince(r.reminded_at, now) >= AGAIN_AFTER_DAYS) : !ends(r, now, WARN_AFTER_DAYS) && !r.reminders);
const endsToday = (r, now = /* @__PURE__ */ new Date()) => r.status === "pending" && ends(r, now, CLOSE_AFTER_DAYS) && (warned(r, now) ? daysSince(r.warned_at, now) >= 1 : tried(r, now) && daysSince(r.warn_tried, now) >= UNWARNED_DAYS);
const triedNow = (r, now = /* @__PURE__ */ new Date()) => tried(r, now) ? r.warn_tried : now.toISOString();
function messagesDue(pending, bookOf, now = /* @__PURE__ */ new Date()) {
  const byLender = /* @__PURE__ */ new Map();
  for (const r of pending) {
    const book = bookOf(r.book_id);
    const lender = normEmail(r.owner_email || book?.owner_email);
    if (!lender || book?.status !== "available") continue;
    byLender.set(lender, [...byLender.get(lender) || [], r]);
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
const SILENT_DAYS = 30;
const leftUnanswered = (r, now = /* @__PURE__ */ new Date()) => r.status === "cancelled" && !!r.unanswered && daysSince(r.unanswered, now) < SILENT_DAYS;
function dueDateNow(request, now = /* @__PURE__ */ new Date()) {
  const wanted = request.due_date ? String(request.due_date).slice(0, 10) : null;
  const today = now.toISOString().slice(0, 10);
  if (!wanted || wanted >= today) return wanted;
  const asked = String(request.requested_date || request.created_date).slice(0, 10);
  const days = Math.max(1, Math.round((Date.parse(wanted) - Date.parse(asked)) / DAY));
  return new Date(Date.parse(today) + days * DAY).toISOString().slice(0, 10);
}
export {
  CLOSE_AFTER_DAYS,
  FIRST_AFTER_DAYS,
  dueDateNow,
  endsToday,
  leftUnanswered,
  messagesDue,
  triedNow
};
