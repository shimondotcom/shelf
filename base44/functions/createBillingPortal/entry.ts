import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { billingEnabled, getSubscription, planUrl } from "../../shared/plans.ts";
import { stripe } from "../../shared/stripe.ts";

// Stripe's customer portal: change card, switch monthly/yearly, cancel, see invoices. -> { url }
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!billingEnabled()) return Response.json({ error: 'Billing is not set up on this server.' }, { status: 400 });

    const sub = await getSubscription(base44.asServiceRole.entities, user.email);
    if (!sub?.stripe_customer_id) return Response.json({ error: 'No billing account yet.' }, { status: 400 });
    const session = await stripe('POST', 'billing_portal/sessions', { customer: sub.stripe_customer_id, return_url: planUrl() });
    return Response.json({ url: session.url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
