// Damage cover, part of deposits (deposits.ts): when a book comes back badly damaged, the lender can ask
// the borrower to pay for another copy with the card they saved. Off unless DAMAGE_COVER_ENABLED=true,
// on top of deposits. It counts only for deposits asked for while it's on (covers_damage).
//
// The condition of a book is between the two of them (Shimon, 30 December 2026): Shelf never judges it.
// Marking the book as returned releases the deposit. For REPORT_DAYS after that the lender can report
// damage, with a photo (status 'claimed', claim_kind 'damage'). The card is charged only when the
// borrower says yes. A no, or no answer for CONTEST_DAYS, closes the report and nothing is charged.
//
// Photos (how the book was when it was lent, and the damage) are in a private bucket and seen only by
// the two of them, through links that work for an hour.
import { deletePhotos, newPhotoPath, savePhoto } from "./handoverPhoto.ts";

export const BUCKET = "damage";
export const REPORT_DAYS = 7;
const KEEP_AFTER_REPORT = 30; // days, so the two of them can read each other's words
const KEEP_AFTER_CHARGE = 180; // days, in case one of them has a question about the charge
const DAY = 24 * 60 * 60 * 1000;

export const damageSwitchedOn = (): boolean => Deno.env.get("DAMAGE_COVER_ENABLED") === "true";
export const isDamage = (d: any): boolean => d?.claim_kind === "damage";

const today = (now: Date) => now.toISOString().slice(0, 10);
export const reportUntil = (now = new Date()) => today(new Date(now.getTime() + REPORT_DAYS * DAY));

// The lender has the book back and hasn't reported anything yet.
export const canReportDamage = (d: any, now = new Date()): boolean =>
  !!d?.covers_damage && d.status === "released" && !d.claim_kind && !!d.damage_until && today(now) <= d.damage_until;

// A photo from the website ({ data } in base64), as a file of this deposit. undefined when it can't be read.
// It's drawn again, which also drops what phones store inside photos, such as where they were taken.
export async function storeDamagePhoto(bucket: any, photo: any, depositId: string) {
  try {
    const { smallJpeg } = await import("../../server/agent/vision.js");
    return await savePhoto(bucket, newPhotoPath(depositId), await smallJpeg({ data: String(photo?.data || "") }));
  } catch (e) {
    console.error("damage photo", e.message);
    return undefined;
  }
}

// Nothing can be asked or decided about this deposit any more.
function settled(d: any, now: Date): boolean {
  if (d.status === "cancelled") return true;
  const since = (at: any) => (now.getTime() - new Date(at || 0).getTime()) / DAY;
  if (d.status === "released") return isDamage(d) ? since(d.settled_at) > KEEP_AFTER_REPORT : !d.damage_until || today(now) > d.damage_until;
  return d.status === "charged" && since(d.charged_at) > KEEP_AFTER_CHARGE;
}

// Daily: photos of deposits that are settled, and what the two of them wrote about the damage.
export async function forgetDamagePhotos(entities: any, bucket: any, now = new Date()) {
  let forgotten = 0;
  for (const d of await entities.Deposit.filter({ status: { $in: ["cancelled", "released", "charged"] } })) {
    if (!(d.before_photo || d.damage_photo || d.damage_note || d.damage_answer) || !settled(d, now)) continue;
    await deletePhotos(bucket, [d.before_photo, d.damage_photo]);
    await entities.Deposit.update(d.id, { before_photo: null, damage_photo: null, damage_note: null, damage_answer: null });
    forgotten++;
  }
  return forgotten;
}

// The lender deletes their account: nobody is left to get another copy.
export async function dropDamageReports(entities: any, lenderEmail: string) {
  for (const d of await entities.Deposit.filter({ lender_email: lenderEmail, status: { $in: ["released", "claimed", "disputed", "charge_failed"] } })) {
    if (isDamage(d) || d.damage_until) await entities.Deposit.update(d.id, { status: "released", damage_until: null });
  }
}
