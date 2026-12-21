import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { billingEnabled, getSubscription, isPlus, planUrl } from "../../shared/plans.ts";
import { stripe, plusPriceId } from "../../shared/stripe.ts";

// Starts Stripe Checkout for Shelf Plus. Body: { interval: 'month' | 'year' } -> { url }
// The Stripe webhook (api/billing/webhook.js) turns the paid session into a subscription row.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!billingEnabled()) return Response.json({ error: 'Billing is not set up on this server.' }, { status: 400 });

    const { interval } = await req.json().catch(() => ({}));
    const iv = interval === 'year' ? 'year' : 'month';
    const email = user.email.toLowerCase();
    const sub = await getSubscription(base44.asServiceRole.entities, email);
    if (isPlus(sub)) return Response.json({ error: 'You already have Shelf Plus.' }, { status: 400 });

    // Phone-only (WhatsApp) accounts have a placeholder address that gets no mail;
    // let Checkout ask for a real one for the receipt.
    const realEmail = !email.endsWith('@phone.shelf.is');
    const session = await stripe('POST', 'checkout/sessions', {
      mode: 'subscription',
      line_items: { 0: { price: await plusPriceId(iv), quantity: 1 } },
      customer: sub?.stripe_customer_id || undefined,
      customer_email: !sub?.stripe_customer_id && realEmail ? email : undefined,
      client_reference_id: user.id,
      metadata: { user_email: email },
      subscription_data: { metadata: { user_email: email } },
      allow_promotion_codes: 'true',
      success_url: `${planUrl()}?checkout=success`,
      cancel_url: planUrl(),
    });
    return Response.json({ url: session.url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
