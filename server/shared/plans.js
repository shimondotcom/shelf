const FREE_LIMITS = { photo_scans: 30, groups: 1 };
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
function monthStart(now = /* @__PURE__ */ new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}
async function photoScansThisMonth(entities, email) {
  const rows = await entities.UsageEvent.filter(
    { user_email: lower(email), kind: "photo_scan", created_date: { $gte: monthStart() } },
    null,
    1e3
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
  const plan = await planFor(entities, email);
  if (!plan.limits) {
    if (plan.billing) await recordScans(entities, email, count);
    return { ok: true, used: null, limit: null };
  }
  const used = await photoScansThisMonth(entities, email);
  const limit = plan.limits.photo_scans;
  if (used + count > limit) return { ok: false, used, limit };
  await recordScans(entities, email, count);
  return { ok: true, used: used + count, limit };
}
async function recordScans(entities, email, count) {
  const rows = Array.from({ length: count }, () => ({ user_email: lower(email), kind: "photo_scan", created_by: lower(email) }));
  await entities.UsageEvent.bulkCreate(rows);
}
function scanLimitMessage(limit) {
  return `You've used your ${limit} free photo scans this month. Shelf Plus ($4 a month) has no limit: ${planUrl()}`;
}
async function canStartGroup(entities, email) {
  const plan = await planFor(entities, email);
  if (!plan.limits) return { ok: true, limit: null };
  const owned = await entities.LendingGroup.filter({ owner_email: lower(email) }, null, 50);
  return { ok: owned.length < plan.limits.groups, limit: plan.limits.groups };
}
export {
  FREE_LIMITS,
  PRICES,
  billingEnabled,
  canStartGroup,
  getSubscription,
  isPlus,
  photoScansThisMonth,
  planFor,
  planUrl,
  scanLimitMessage,
  usePhotoScans
};
