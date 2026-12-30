import { deletePhotos, newPhotoPath, savePhoto } from "./handoverPhoto.js";
const BUCKET = "damage";
const REPORT_DAYS = 7;
const KEEP_AFTER_REPORT = 30;
const KEEP_AFTER_CHARGE = 180;
const DAY = 24 * 60 * 60 * 1e3;
const damageSwitchedOn = () => Deno.env.get("DAMAGE_COVER_ENABLED") === "true";
const isDamage = (d) => d?.claim_kind === "damage";
const today = (now) => now.toISOString().slice(0, 10);
const reportUntil = (now = /* @__PURE__ */ new Date()) => today(new Date(now.getTime() + REPORT_DAYS * DAY));
const canReportDamage = (d, now = /* @__PURE__ */ new Date()) => !!d?.covers_damage && d.status === "released" && !d.claim_kind && !!d.damage_until && today(now) <= d.damage_until;
async function storeDamagePhoto(bucket, photo, depositId) {
  try {
    const { smallJpeg } = await import("../agent/vision.js");
    return await savePhoto(bucket, newPhotoPath(depositId), await smallJpeg({ data: String(photo?.data || "") }));
  } catch (e) {
    console.error("damage photo", e.message);
    return void 0;
  }
}
function settled(d, now) {
  if (d.status === "cancelled") return true;
  const since = (at) => (now.getTime() - new Date(at || 0).getTime()) / DAY;
  if (d.status === "released") return isDamage(d) ? since(d.settled_at) > KEEP_AFTER_REPORT : !d.damage_until || today(now) > d.damage_until;
  return d.status === "charged" && since(d.charged_at) > KEEP_AFTER_CHARGE;
}
async function forgetDamagePhotos(entities, bucket, now = /* @__PURE__ */ new Date()) {
  let forgotten = 0;
  for (const d of await entities.Deposit.filter({ status: { $in: ["cancelled", "released", "charged"] } })) {
    if (!(d.before_photo || d.damage_photo || d.damage_note || d.damage_answer) || !settled(d, now)) continue;
    await deletePhotos(bucket, [d.before_photo, d.damage_photo]);
    await entities.Deposit.update(d.id, { before_photo: null, damage_photo: null, damage_note: null, damage_answer: null });
    forgotten++;
  }
  return forgotten;
}
async function dropDamageReports(entities, lenderEmail) {
  for (const d of await entities.Deposit.filter({ lender_email: lenderEmail, status: { $in: ["released", "claimed", "disputed", "charge_failed"] } })) {
    if (isDamage(d) || d.damage_until) await entities.Deposit.update(d.id, { status: "released", damage_until: null });
  }
}
export {
  BUCKET,
  REPORT_DAYS,
  canReportDamage,
  damageSwitchedOn,
  dropDamageReports,
  forgetDamagePhotos,
  isDamage,
  reportUntil,
  storeDamagePhoto
};
