// Generated from functions/createCheckout.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { billingEnabled, getSubscription, isPlus, planUrl } from "../shared/plans.js";
import { stripe, plusPriceId } from "../shared/stripe.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!billingEnabled()) return Response.json({ error: "Billing is not set up on this server." }, { status: 400 });
    const { interval } = await req.json().catch(() => ({}));
    const iv = interval === "year" ? "year" : "month";
    const email = user.email.toLowerCase();
    const sub = await getSubscription(api.asServiceRole.entities, email);
    if (isPlus(sub)) return Response.json({ error: "You already have Shelf Plus." }, { status: 400 });
    const realEmail = !email.endsWith("@phone.shelf.is");
    const session = await stripe("POST", "checkout/sessions", {
      mode: "subscription",
      line_items: { 0: { price: await plusPriceId(iv), quantity: 1 } },
      customer: sub?.stripe_customer_id || void 0,
      customer_email: !sub?.stripe_customer_id && realEmail ? email : void 0,
      client_reference_id: user.id,
      metadata: { user_email: email },
      subscription_data: { metadata: { user_email: email } },
      allow_promotion_codes: "true",
      success_url: `${planUrl()}?checkout=success`,
      cancel_url: planUrl()
    });
    return Response.json({ url: session.url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
