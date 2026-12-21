// Generated from functions/createBillingPortal.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { billingEnabled, getSubscription, planUrl } from "../shared/plans.js";
import { stripe } from "../shared/stripe.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!billingEnabled()) return Response.json({ error: "Billing is not set up on this server." }, { status: 400 });
    const sub = await getSubscription(api.asServiceRole.entities, user.email);
    if (!sub?.stripe_customer_id) return Response.json({ error: "No billing account yet." }, { status: 400 });
    const session = await stripe("POST", "billing_portal/sessions", { customer: sub.stripe_customer_id, return_url: planUrl() });
    return Response.json({ url: session.url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
