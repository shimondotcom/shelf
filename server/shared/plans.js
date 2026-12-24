const FREE_LIMITS = { groups: 1 };
const DAILY_SCAN_CAP = 100;
const PRICES = {
  month: { amount: 400, lookup_key: "shelf_plus_monthly", label: "$4 a month" },
  year: { amount: 3600, lookup_key: "shelf_plus_yearly", label: "$36 a year" }
};
const LIVE_STATUSES = /* @__PURE__ */ new Set(["active", "trialing", "past_due"]);
const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";
const planUrl = () => `${APP_URL()}/plan`;
function billingEnabled() {
  return !!Deno.env.get("STRIPE_SECRET_KEY");
}
const lower = (s) => String(s || "").trim().toLowerCase();
async function getSubscription(entities, email) {
  const rows = await entities.Subscription.filter({ user_email: lower(email) }, "-updated_date", 1);
  return rows[0] || null;
}
function isPlus(sub) {
  return !!sub && LIVE_STATUSES.has(sub.status);
}
async function photoScansToday(entities, email) {
  const since = new Date(Date.now() - 24 * 3600 * 1e3).toISOString();
  const rows = await entities.UsageEvent.filter(
    { user_email: lower(email), kind: "photo_scan", created_date: { $gte: since } },
    null,
    DAILY_SCAN_CAP + 50
  );
  return rows.length;
}
async function planFor(entities, email) {
  if (!billingEnabled()) return { billing: false, plan: "unlimited", limits: null, subscription: null };
  const sub = await getSubscription(entities, email);
  if (isPlus(sub)) return { billing: true, plan: "plus", limits: null, subscription: sub };
  return { billing: true, plan: "free", limits: FREE_LIMITS, subscription: sub };
}
async function usePhotoScans(entities, email, count = 1) {
  if (!billingEnabled()) return { ok: true, used: null, limit: null };
  const used = await photoScansToday(entities, email);
  const limit = DAILY_SCAN_CAP;
  if (used + count > limit) return { ok: false, used, limit };
  await recordScans(entities, email, count);
  return { ok: true, used: used + count, limit };
}
async function recordScans(entities, email, count) {
  const rows = Array.from({ length: count }, () => ({ user_email: lower(email), kind: "photo_scan", created_by: lower(email) }));
  await entities.UsageEvent.bulkCreate(rows);
}
function scanLimitMessage(limit) {
  return `That's ${limit} photos in a day, which is Shelf's daily limit. Send more tomorrow.`;
}
async function canStartGroup(entities, email) {
  const plan = await planFor(entities, email);
  if (!plan.limits) return { ok: true, limit: null };
  const owned = await entities.LendingGroup.filter({ owner_email: lower(email) }, null, 50);
  return { ok: owned.length < plan.limits.groups, limit: plan.limits.groups };
}
export {
  DAILY_SCAN_CAP,
  FREE_LIMITS,
  PRICES,
  billingEnabled,
  canStartGroup,
  getSubscription,
  isPlus,
  photoScansToday,
  planFor,
  planUrl,
  scanLimitMessage,
  usePhotoScans
};
