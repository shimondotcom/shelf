import { household } from "./household.js";
import { normEmail, publicName } from "./groups.js";
import { sweepPhotos } from "./handoverPhoto.js";
const HOUR = 60 * 60 * 1e3;
const KEEP_DAYS = 30;
const DRAFT_HOURS = 24;
const MOST_TEXT = 500;
const MOST_PLANS = 12;
const planText = (text) => String(text || "").split(/\s*\n\s*/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).reduce((all, line) => all ? `${all}${/[.,:;!?،。，।]$/.test(all) ? "" : ","} ${line}` : line, "").slice(0, MOST_TEXT);
const roleIn = (request, email) => normEmail(request.owner_email) === normEmail(email) ? "lender" : normEmail(request.requester_email) === normEmail(email) ? "borrower" : null;
const canPickUp = (request, email) => request.status === "approved" && normEmail(request.requester_email) === normEmail(email);
const arranged = (request) => request.handover?.how === "pickup" || !!request.handover?.agreed;
const stillWaiting = (request, loans) => !loans.some((l) => l.book_id === request.book_id && normEmail(l.borrower_email) === normEmail(request.requester_email) && new Date(l.created_date) >= new Date(request.created_date));
async function waitingFor(entities, ownerEmail, ids) {
  if (!ids.length) return [];
  const owner = { $in: [.../* @__PURE__ */ new Set([ownerEmail, ...await household(entities, ownerEmail)])] };
  const rows = await entities.LendingRequest.filter({ book_id: { $in: ids }, owner_email: owner, status: { $in: ["pending", "approved"] } }, "-created_date", 200);
  const loans = rows.length ? await entities.LendingHistory.filter({ book_id: { $in: ids } }, "-created_date", 500) : [];
  return rows.filter((r) => r.status === "pending" || stillWaiting(r, loans)).map((r) => ({ id: r.id, book_id: r.book_id, title: r.book_title || "", name: publicName(r.requester_name, "A member") }));
}
const older = (at, hours, now) => !at || now - new Date(at).getTime() > hours * HOUR;
const REMIND_HOURS = 20;
const remindedToday = (request, now = Date.now()) => [request.handover_checks?.borrower, request.handover_checks?.reminded].some((at) => at && !older(at, REMIND_HOURS, now));
async function forgetOldPlans(entities, now = Date.now(), photos = null) {
  const approved = await entities.LendingRequest.filter({ status: "approved" }, null, 5e3);
  const keep = /* @__PURE__ */ new Set();
  for (const r of approved) {
    if (!r.handover) continue;
    if (older(r.handover.at, KEEP_DAYS * 24, now)) await entities.LendingRequest.update(r.id, { handover: null });
    else if (r.handover.photo) keep.add(r.handover.photo);
  }
  if (photos) await sweepPhotos(photos, keep, now);
  for (const u of await entities.User.list(null, 5e3)) {
    for (const key of ["agent_state", "sim_state"]) {
      if (u[key]?.hand && older(u[key].hand.at, DRAFT_HOURS, now)) await entities.User.update(u.id, { [key]: { ...u[key], hand: null } });
    }
  }
}
export {
  MOST_PLANS,
  MOST_TEXT,
  arranged,
  canPickUp,
  forgetOldPlans,
  planText,
  remindedToday,
  roleIn,
  stillWaiting,
  waitingFor
};
