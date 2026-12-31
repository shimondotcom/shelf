// POST /api/billing/webhook — Stripe webhook for Shelf Plus.
// In Stripe: Developers > Webhooks > Add endpoint, URL https://shelf.is/api/billing/webhook,
// events checkout.session.completed (also used for saved cards) and customer.subscription.created/updated/deleted.
// Its signing secret goes in STRIPE_WEBHOOK_SECRET. Off (503) without it.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { admin } from '../../server/client.js';
import { createEntities } from '../../lib/entities.js';
import { stripe } from '../../server/shared/stripe.js';
import { finishCard } from '../../server/shared/deposits.js';
import { finishProfileCard } from '../../server/shared/savedCards.js';

const db = createEntities(admin);
const TOLERANCE_S = 300;
const LIVE = new Set(['active', 'trialing', 'past_due']);

export function verifySignature(payload, header, secret, now = Date.now()) {
  const parts = String(header || '').split(',').map((p) => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length) return false;
  if (Math.abs(now / 1000 - Number(t)) > TOLERANCE_S) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex'));
  return sigs.some((s) => {
    const b = Buffer.from(s);
    return b.length === expected.length && timingSafeEqual(b, expected);
  });
}

// Stripe API versions from 2025 move the period end onto the subscription item.
function periodEnd(sub) {
  const s = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return s ? new Date(s * 1000).toISOString() : null;
}

async function saveSubscription(sub, emailHint) {
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
  // A subscription we know stays with its owner, whose email may have changed since
  // checkout (a WhatsApp-only account joined into a web account).
  const [known] = await db.Subscription.filter({ stripe_subscription_id: sub.id }, '-updated_date', 1);
  let email = (known?.user_email || sub.metadata?.user_email || emailHint || '').toLowerCase();
  if (!email && customer) {
    const [row] = await db.Subscription.filter({ stripe_customer_id: customer }, '-updated_date', 1);
    email = row?.user_email || '';
  }
  if (!email) {
    console.warn('billing webhook: no Shelf user for subscription', sub.id);
    return;
  }
  const [existing] = await db.Subscription.filter({ user_email: email }, '-updated_date', 1);
  // An old, ended subscription must not overwrite a newer live one.
  if (existing && existing.stripe_subscription_id && existing.stripe_subscription_id !== sub.id
      && LIVE.has(existing.status) && !LIVE.has(sub.status)) return;

  const data = {
    user_email: email,
    plan: 'plus',
    status: sub.status,
    stripe_customer_id: customer,
    stripe_subscription_id: sub.id,
    price_interval: sub.items?.data?.[0]?.price?.recurring?.interval || null,
    current_period_end: periodEnd(sub),
    cancel_at_period_end: !!sub.cancel_at_period_end,
  };
  if (existing) await db.Subscription.update(existing.id, data);
  else await db.Subscription.create({ ...data, created_by: email });
}

export async function POST(request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.STRIPE_SECRET_KEY) {
    return Response.json({ error: 'Billing is not configured' }, { status: 503 });
  }
  const payload = await request.text();
  if (!verifySignature(payload, request.headers.get('stripe-signature'), secret)) {
    return Response.json({ error: 'Bad signature' }, { status: 400 });
  }
  const event = JSON.parse(payload);
  const obj = event.data?.object || {};
  try {
    if (event.type === 'checkout.session.completed' && obj.mode === 'subscription' && obj.subscription) {
      // Re-read from Stripe so events arriving out of order still save the latest state.
      const sub = await stripe('GET', `subscriptions/${obj.subscription}`);
      await saveSubscription(sub, obj.metadata?.user_email || obj.customer_details?.email);
    } else if (event.type === 'checkout.session.completed' && obj.mode === 'setup' && obj.metadata?.deposit_id) {
      await finishCard({ asServiceRole: { entities: db } }, obj.id);
    } else if (event.type === 'checkout.session.completed' && obj.mode === 'setup' && obj.metadata?.card_for) {
      await finishProfileCard({ asServiceRole: { entities: db } }, obj.id);
    } else if (event.type?.startsWith('customer.subscription.')) {
      const sub = event.type === 'customer.subscription.deleted' ? obj : await stripe('GET', `subscriptions/${obj.id}`);
      await saveSubscription(sub);
    }
  } catch (e) {
    console.error('billing webhook', event.type, e);
    return Response.json({ error: 'Webhook handler failed' }, { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}
