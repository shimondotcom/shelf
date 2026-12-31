// Generated from functions/getMyDeposits.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { openRequestsFor } from "../shared/household.js";
import { CURRENCIES, currencyFor, damageCovered, depositsEnabled, howKnown, view } from "../shared/deposits.js";
import { savedCard } from "../shared/savedCards.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!depositsEnabled()) return Response.json({ enabled: false, deposits: [] });
    const { deposit_id } = await req.json().catch(() => ({}));
    const entities = api.asServiceRole.entities;
    const email = user.email.toLowerCase();
    if (deposit_id) {
      const d = await entities.Deposit.get(deposit_id).catch(() => null);
      if (!d || d.lender_email !== email && d.borrower_email !== email && user.role !== "admin") {
        return Response.json({ error: "Deposit not found." }, { status: 404 });
      }
      const book = await entities.Book.get(d.book_id).catch(() => null);
      const card = d.borrower_email === email && d.status === "requested" ? await savedCard(entities, email) : null;
      return Response.json({
        enabled: true,
        deposits: [view(d, email, book)],
        saved_card: card ? { brand: card.card_brand, last4: card.card_last4 } : null
      });
    }
    const [lent, borrowed, asked] = await Promise.all([
      entities.Deposit.filter({ lender_email: email }, "-created_date", 200),
      entities.Deposit.filter({ borrower_email: email }, "-created_date", 200),
      openRequestsFor(entities, user)
    ]);
    const known = await Promise.all(asked.map(async (r) => [r.id, await howKnown(entities, email, r.requester_email)]));
    const currency = currencyFor(user);
    const c = CURRENCIES[currency];
    return Response.json({
      enabled: true,
      known: Object.fromEntries(known),
      // how well they know who is asking, by request
      deposits: [...lent, ...borrowed].map((d) => view(d, email)),
      terms: { symbol: c.symbol, min: c.min / 100, max: c.max / 100, suggested: c.suggested / 100, damage: damageCovered() }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
