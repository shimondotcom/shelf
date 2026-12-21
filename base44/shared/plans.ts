// Shelf Plus: the paid plan on the hosted site (shelf.is).
//
// Free:  the whole web app, 30 AI photo scans a month (Dewey or the web shelf scan),
//        and 1 lending group you run. Joining other people's groups is unlimited.
// Plus:  $4/month or $36/year, no limits.
//
// Billing is on only when STRIPE_SECRET_KEY is set. Without it (any self-hosted
// copy), everyone gets everything and none of this touches the database.
//
// `entities` is a service-role entity client: base44.asServiceRole.entities in a
// function, createEntities(admin) on the server.

export const FREE_LIMITS = { photo_scans: 30, groups: 1 };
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

function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export async function photoScansThisMonth(entities: any, email: string): Promise<number> {
  const rows = await entities.UsageEvent.filter(
    { user_email: lower(email), kind: 'photo_scan', created_date: { $gte: monthStart() } },
    null, 1000,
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
export async function usePhotoScans(entities: any, email: string, count = 1) {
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

async function recordScans(entities: any, email: string, count: number) {
  const rows = Array.from({ length: count }, () => ({ user_email: lower(email), kind: 'photo_scan', created_by: lower(email) }));
  await entities.UsageEvent.bulkCreate(rows);
}

export function scanLimitMessage(limit: number) {
  return `You've used your ${limit} free photo scans this month. Shelf Plus ($4 a month) has no limit: ${planUrl()}`;
}

// Call before someone starts a new lending group. -> { ok, limit }
export async function canStartGroup(entities: any, email: string) {
  const plan = await planFor(entities, email);
  if (!plan.limits) return { ok: true, limit: null };
  const owned = await entities.LendingGroup.filter({ owner_email: lower(email) }, null, 50);
  return { ok: owned.length < plan.limits.groups, limit: plan.limits.groups };
}
