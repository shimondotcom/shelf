// Getting a book from the lender to the borrower once a request is approved: the lender leaves
// it somewhere to be picked up, or either of them suggests a time and place to meet.
//
// The plan is kept on the request (in extra) as `handover`:
//   { how: "pickup" | "meet", by: "lender" | "borrower", text, at, agreed, count, photo, photo_at }
// photo: a picture of where it is, in a private bucket (handoverPhoto.ts).
// Its text can be an address with a door code, so it goes only to the other person in the loan
// (WhatsApp and their Lending page), never into an email, a notification, a log or Dewey's saved
// chats. It's deleted when the book changes hands, when the request is cancelled, and after
// KEEP_DAYS if neither happens. The Privacy page describes this, so change them together.
//
// The lender's own pickup place is remembered for the next book (Shimon, December 2026), as
// users.extra.pickup_place = { text, at }, until they replace it or ask us to forget it. Only
// they see it: it goes to a borrower only when they send it for that book.
import { household } from "./household.ts";
import { normEmail, publicName } from "./groups.ts";
import { sweepPhotos } from "./handoverPhoto.ts";

const HOUR = 60 * 60 * 1000;
const KEEP_DAYS = 30;
const DRAFT_HOURS = 24; // what someone typed to Dewey and never said yes to
export const MOST_TEXT = 500; // WhatsApp allows 1,024 characters around it
export const MOST_PLANS = 12; // messages about one book, back and forth

// One line, because WhatsApp doesn't take line breaks inside a message with buttons.
export const planText = (text) => String(text || "").split(/\s*\n\s*/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean)
  .reduce((all, line) => (all ? `${all}${/[.,:;!?،。，।]$/.test(all) ? "" : ","} ${line}` : line), "").slice(0, MOST_TEXT);

export const roleIn = (request, email) =>
  normEmail(request.owner_email) === normEmail(email) ? "lender" : normEmail(request.requester_email) === normEmail(email) ? "borrower" : null;

// Once the lender has said yes, the borrower can say they have the book. The lender is told.
export const canPickUp = (request, email) => request.status === "approved" && normEmail(request.requester_email) === normEmail(email);
// Whether the lender arranged it with them, by leaving the book or agreeing to meet.
export const arranged = (request) => request.handover?.how === "pickup" || !!request.handover?.agreed;

// An approved request whose book did change hands stays "approved" when nobody said so on the
// request itself (the book was lent another way, or before Shelf kept track). There's nothing
// left to arrange once the book has been lent to that person since. loans: lending_history rows
export const stillWaiting = (request, loans) => !loans.some((l) => l.book_id === request.book_id
  && normEmail(l.borrower_email) === normEmail(request.requester_email) && new Date(l.created_date) >= new Date(request.created_date));

// Who asked for these books of theirs and hasn't had them yet.
export async function waitingFor(entities, ownerEmail, ids) {
  if (!ids.length) return [];
  const owner = { $in: [...new Set([ownerEmail, ...await household(entities, ownerEmail)])] };
  const rows = await entities.LendingRequest.filter({ book_id: { $in: ids }, owner_email: owner, status: { $in: ["pending", "approved"] } }, "-created_date", 200);
  const loans = rows.length ? await entities.LendingHistory.filter({ book_id: { $in: ids } }, "-created_date", 500) : [];
  return rows.filter((r) => r.status === "pending" || stillWaiting(r, loans))
    .map((r) => ({ id: r.id, book_id: r.book_id, title: r.book_title || "", name: publicName(r.requester_name, "A member") }));
}

const older = (at, hours, now) => !at || now - new Date(at).getTime() > hours * HOUR;

// The lender can have the borrower reminded that the book is still waiting, once a day. The
// question "do you have it yet?" (handoverChecks.ts) counts too, so nobody hears twice in a day.
const REMIND_HOURS = 20;
export const remindedToday = (request, now = Date.now()) =>
  [request.handover_checks?.borrower, request.handover_checks?.reminded].some((at) => at && !older(at, REMIND_HOURS, now));

// Run daily (sendRequestReminders): plans nobody finished, drafts left in Dewey's chats, and
// photos (photos: their bucket) that belong to neither.
export async function forgetOldPlans(entities, now = Date.now(), photos = null) {
  const approved = await entities.LendingRequest.filter({ status: "approved" }, null, 5000);
  const keep = new Set();
  for (const r of approved) {
    if (!r.handover) continue;
    if (older(r.handover.at, KEEP_DAYS * 24, now)) await entities.LendingRequest.update(r.id, { handover: null });
    else if (r.handover.photo) keep.add(r.handover.photo);
  }
  if (photos) await sweepPhotos(photos, keep, now);
  for (const u of await entities.User.list(null, 5000)) {
    for (const key of ["agent_state", "sim_state"]) {
      if (u[key]?.hand && older(u[key].hand.at, DRAFT_HOURS, now)) await entities.User.update(u.id, { [key]: { ...u[key], hand: null } });
    }
  }
}
