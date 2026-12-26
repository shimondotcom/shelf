import { normEmail } from "./groups.js";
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
const older = (at, hours, now) => !at || now - new Date(at).getTime() > hours * HOUR;
async function forgetOldPlans(entities, now = Date.now()) {
  const approved = await entities.LendingRequest.filter({ status: "approved" }, null, 5e3);
  for (const r of approved) {
    if (r.handover && older(r.handover.at, KEEP_DAYS * 24, now)) await entities.LendingRequest.update(r.id, { handover: null });
  }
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
  roleIn,
  stillWaiting
};
