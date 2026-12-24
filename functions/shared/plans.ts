// Shelf Plus: the paid plan on the hosted site (shelf.is).
//
// Free:  the whole web app, unlimited AI photo scans (Dewey or the web shelf scan),
//        and 1 lending group you run. Joining other people's groups is unlimited.
// Plus:  $4/month or $36/year, start as many groups as you like.
//
// Photo scans are free for everyone. Each one costs an AI call, so on the hosted site
// there is a fair-use cap per person per day (DAILY_SCAN_CAP), the same on every plan,
// to stop a script or a stolen account from running up the bill.
//
// Billing is on only when STRIPE_SECRET_KEY is set. Without it (any self-hosted
// copy), everyone gets everything and none of this touches the database.
//
// `entities` is a service-role entity client: api.asServiceRole.entities in a
// function, createEntities(admin) on the server.

export const FREE_LIMITS = { groups: 1 };
export const DAILY_SCAN_CAP = 100;
export const PRICES = {
  month: { amount: 400, lookup_key: 'shelf_plus_monthly', label: '$4 a month' },
  year: { amount: 3600, lookup_key: 'shelf_plus_yearly', label: '$36 a year' },
};
// past_due keeps Plus while Stripe retries the card.
const LIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);

const APP_URL = () => Deno.env.get('APP_URL') || 'https://shelf.is';
export const planUrl = () => `${APP_URL()}/plan`;

export function billingEnabled(): boolean {
  return !!Deno.env.get('STRIPE_SECRET_KEY');
}

const lower = (s: string) => String(s || '').trim().toLowerCase();

export async function getSubscription(entities: any, email: string) {
  const rows = await entities.Subscription.filter({ user_email: lower(email) }, '-updated_date', 1);
  return rows[0] || null;
}

export function isPlus(sub: any): boolean {
  return !!sub && LIVE_STATUSES.has(sub.status);
}

// Scans in the last 24 hours.
export async function photoScansToday(entities: any, email: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const rows = await entities.UsageEvent.filter(
    { user_email: lower(email), kind: 'photo_scan', created_date: { $gte: since } },
    null, DAILY_SCAN_CAP + 50,
  );
  return rows.length;
}

// What the person's plan allows right now. limits: null = unlimited.
export async function planFor(entities: any, email: string) {
  if (!billingEnabled()) return { billing: false, plan: 'unlimited', limits: null, subscription: null };
  const sub = await getSubscription(entities, email);
  if (isPlus(sub)) return { billing: true, plan: 'plus', limits: null, subscription: sub };
  return { billing: true, plan: 'free', limits: FREE_LIMITS, subscription: sub };
}

// Call before an AI photo scan. -> { ok, used, limit }. Records `count` scans when ok.
// Free and Plus alike; only the daily fair-use cap can say no (hosted site only).
export async function usePhotoScans(entities: any, email: string, count = 1) {
  if (!billingEnabled()) return { ok: true, used: null, limit: null };
  const used = await photoScansToday(entities, email);
  const limit = DAILY_SCAN_CAP;
  if (used + count > limit) return { ok: false, used, limit };
  await recordScans(entities, email, count);
  return { ok: true, used: used + count, limit };
}

async function recordScans(entities: any, email: string, count: number) {
  const rows = Array.from({ length: count }, () => ({ user_email: lower(email), kind: 'photo_scan', created_by: lower(email) }));
  await entities.UsageEvent.bulkCreate(rows);
}

export function scanLimitMessage(limit: number) {
  return `That's ${limit} photos in a day, which is Shelf's daily limit. Send more tomorrow.`;
}

// Call before someone starts a new lending group. -> { ok, limit }
export async function canStartGroup(entities: any, email: string) {
  const plan = await planFor(entities, email);
  if (!plan.limits) return { ok: true, limit: null };
  const owned = await entities.LendingGroup.filter({ owner_email: lower(email) }, null, 50);
  return { ok: owned.length < plan.limits.groups, limit: plan.limits.groups };
}
