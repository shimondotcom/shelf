import { CURRENCIES, OPEN, damageCovered, money } from "./deposits.js";
import { canReportDamage } from "./damage.js";
import { stripe as stripeApi } from "./stripe.js";
import { emailKit, emailLang } from "./emailLanguage.js";
import { hasInbox } from "./whatsappAlerts.js";
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");
const lower = (s) => String(s || "").trim().toLowerCase();
const usualDeposits = () => ({ usd: money(CURRENCIES.usd.suggested, "usd"), ils: money(CURRENCIES.ils.suggested, "ils") });
async function savedCard(entities, email) {
  return (await entities.SavedCard.filter({ user_email: lower(email) }, "-updated_date", 1))[0] || null;
}
const cardView = (c) => c && { brand: c.card_brand, last4: c.card_last4, exp_month: c.exp_month, exp_year: c.exp_year, auto: !!c.auto };
const validOn = (c, day) => !c.exp_year || String(day || (/* @__PURE__ */ new Date()).toISOString()).slice(0, 7) <= `${c.exp_year}-${String(c.exp_month).padStart(2, "0")}`;
async function cardForDeposit(entities, d) {
  const c = await savedCard(entities, d.borrower_email);
  return c?.auto && d.amount <= CURRENCIES[d.currency].suggested && (!d.covers_damage || c.covers_damage) && validOn(c, d.due_date) ? c : null;
}
const cardFields = (c) => ({
  stripe_customer_id: c.stripe_customer_id,
  stripe_payment_method_id: c.stripe_payment_method_id,
  card_brand: c.card_brand,
  card_last4: c.card_last4
});
const needed = (d) => ["saved", "charging", ...OPEN].includes(d.status) || canReportDamage(d);
const depositsOf = async (entities, email) => (await entities.Deposit.filter({ borrower_email: lower(email) }, "-created_date", 500)).filter((d) => d.stripe_payment_method_id);
async function dropUnused(entities, email, cards, keep, stripe) {
  const deposits = await depositsOf(entities, email);
  const inUse = /* @__PURE__ */ new Set([keep, ...deposits.filter(needed).map((d) => d.stripe_payment_method_id)]);
  const ids = new Set([...cards, ...deposits].map((x) => x.stripe_payment_method_id));
  for (const id of ids) {
    if (inUse.has(id)) continue;
    try {
      await stripe("POST", `payment_methods/${encodeURIComponent(id)}/detach`, {});
    } catch (e) {
      if (!e?.stripe || e.status !== 404 && !/not attached/i.test(e.message)) throw e;
    }
  }
}
async function startProfileCard(api, user, stripe = stripeApi) {
  const email = lower(user.email);
  let customer = (await savedCard(api.asServiceRole.entities, email))?.stripe_customer_id;
  if (!customer) {
    customer = (await stripe("POST", "customers", { email: hasInbox(email) ? email : void 0, name: user.full_name || void 0, metadata: { user_email: email } })).id;
  }
  const { t } = emailKit(await emailLang(api, email));
  const damage = damageCovered();
  const agree = [
    t("Nothing is charged now. When you borrow a book and the lender asks for a deposit of up to {dollars} or {shekels}, this card is used for it. You agree that Shelf may charge it that amount if the book isn't returned.", { dollars: usualDeposits().usd, shekels: usualDeposits().ils }),
    damage && t("If a book comes back badly damaged, the lender can ask you to pay for another copy. Your card is charged for that only if you agree.")
  ].filter(Boolean).join(" ");
  const session = await stripe("POST", "checkout/sessions", {
    mode: "setup",
    customer,
    currency: "usd",
    allowed_payment_method_types: { 0: "card" },
    wallet_options: { link: { display: "never" } },
    // see startCard in deposits.ts
    metadata: { card_for: email, covers_damage: String(damage) },
    setup_intent_data: { metadata: { card_for: email } },
    custom_text: { submit: { message: agree } },
    success_url: `${APP_URL()}/profile?card_session={CHECKOUT_SESSION_ID}#card`,
    cancel_url: `${APP_URL()}/profile#card`
  });
  return session.url;
}
async function finishProfileCard(api, sessionId, email = null, stripe = stripeApi) {
  const { entities } = api.asServiceRole;
  const s = await stripe("GET", `checkout/sessions/${encodeURIComponent(sessionId)}`, { expand: { 0: "setup_intent.payment_method" } });
  const owner = lower(s.metadata?.card_for);
  if (s.mode !== "setup" || s.status !== "complete" || !owner || email && lower(email) !== owner) return null;
  const pm = s.setup_intent?.payment_method;
  if (s.setup_intent?.status !== "succeeded" || !pm?.id || !pm.customer) return null;
  const before = await entities.SavedCard.filter({ user_email: owner });
  const same = before.find((c) => c.stripe_payment_method_id === pm.id);
  if (same) return same;
  const card = await keepCard(entities, owner, s, true);
  await dropUnused(entities, owner, before, pm.id, stripe);
  for (const c of before) await entities.SavedCard.delete(c.id);
  return card;
}
async function keepCard(entities, email, session, auto) {
  const pm = session.setup_intent.payment_method;
  return entities.SavedCard.create({
    user_email: lower(email),
    stripe_customer_id: typeof session.customer === "string" ? session.customer : session.customer?.id,
    stripe_payment_method_id: pm.id,
    card_brand: pm.card?.brand || null,
    card_last4: pm.card?.last4 || null,
    exp_month: pm.card?.exp_month || null,
    exp_year: pm.card?.exp_year || null,
    auto,
    covers_damage: auto && session.metadata?.covers_damage === "true"
  });
}
async function keepDepositCard(entities, email, session) {
  if (!await savedCard(entities, email)) await keepCard(entities, email, session, false);
}
async function forgetDeclined(entities, d) {
  const cards = await entities.SavedCard.filter({ user_email: lower(d.borrower_email) });
  for (const c of cards) if (c.stripe_payment_method_id === d.stripe_payment_method_id) await entities.SavedCard.delete(c.id);
}
async function removeCard(entities, email, stripe = stripeApi, { leaving = false } = {}) {
  const cards = await entities.SavedCard.filter({ user_email: lower(email) });
  const ids = cards.map((c) => c.stripe_payment_method_id);
  const busy = !leaving && (await depositsOf(entities, email)).find((d) => needed(d) && ids.includes(d.stripe_payment_method_id));
  if (busy) return { in_use: busy.book_title };
  await dropUnused(entities, email, cards, null, stripe);
  for (const c of cards) await entities.SavedCard.delete(c.id);
  return { removed: true };
}
export {
  cardFields,
  cardForDeposit,
  cardView,
  finishProfileCard,
  forgetDeclined,
  keepDepositCard,
  removeCard,
  savedCard,
  startProfileCard,
  usualDeposits
};
