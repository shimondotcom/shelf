import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { planFor, photoScansThisMonth, FREE_LIMITS, PRICES } from "../../shared/plans.ts";

// The caller's plan, this month's photo scans and the prices, for the /plan page.
// Works signed out too (prices only), so the page can be public.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    const prices = { month: PRICES.month.amount, year: PRICES.year.amount };
    if (!user) {
      return Response.json({ billing: !!Deno.env.get('STRIPE_SECRET_KEY'), signed_in: false, free_limits: FREE_LIMITS, prices });
    }
    const db = base44.asServiceRole.entities;
    const plan = await planFor(db, user.email);
    const sub = plan.subscription;
    const groups = plan.billing ? (await db.LendingGroup.filter({ owner_email: user.email.toLowerCase() }, null, 50)).length : null;
    return Response.json({
      billing: plan.billing,
      signed_in: true,
      plan: plan.plan,
      free_limits: FREE_LIMITS,
      prices,
      usage: plan.billing ? { photo_scans: await photoScansThisMonth(db, user.email), groups } : null,
      subscription: sub ? {
        status: sub.status,
        interval: sub.price_interval,
        current_period_end: sub.current_period_end,
        cancel_at_period_end: !!sub.cancel_at_period_end,
        has_customer: !!sub.stripe_customer_id,
      } : null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
