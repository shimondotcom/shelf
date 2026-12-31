// The card a person saved for deposits, on their Profile page (functions/savedCard.ts) or for one
// deposit. Saving one is optional. Stripe holds the card; `saved_cards` has its ids, brand, last four
// digits and expiry.
//
// A card saved on the Profile page (`auto`) is used at once when a lender asks for up to the usual
// deposit, which is what the person agreed to there. For more than that, or with a card saved for a
// single deposit, they first see the amount and tap once on /deposit/<id>.
import { CURRENCIES, OPEN, damageCovered, money } from './deposits.ts';
import { canReportDamage } from './damage.ts';
import { stripe as stripeApi } from './stripe.ts';
import { emailKit, emailLang } from './emailLanguage.ts';
import { hasInbox } from './whatsappAlerts.ts';

const APP_URL = () => (Deno.env.get('APP_URL') || 'https://shelf.is').replace(/\/+$/, '');
const lower = (s: any) => String(s || '').trim().toLowerCase();

// "$20 or ₪70", the most a card is used for without asking first.
export const usualDeposits = () => ({ usd: money(CURRENCIES.usd.suggested, 'usd'), ils: money(CURRENCIES.ils.suggested, 'ils') });

// Joining two accounts can leave two cards: the latest one counts.
export async function savedCard(entities: any, email: string) {
  return (await entities.SavedCard.filter({ user_email: lower(email) }, '-updated_date', 1))[0] || null;
}

// What its owner sees of it. No Stripe ids.
export const cardView = (c: any) => c && ({ brand: c.card_brand, last4: c.card_last4, exp_month: c.exp_month, exp_year: c.exp_year, auto: !!c.auto });

// Whether the card still works on that day (YYYY-MM-DD).
const validOn = (c: any, day: string) => !c.exp_year || String(day || new Date().toISOString()).slice(0, 7) <= `${c.exp_year}-${String(c.exp_month).padStart(2, '0')}`;

// The card to use for this deposit without asking, or null.
export async function cardForDeposit(entities: any, d: any) {
  const c = await savedCard(entities, d.borrower_email);
  return c?.auto && d.amount <= CURRENCIES[d.currency].suggested && (!d.covers_damage || c.covers_damage) && validOn(c, d.due_date) ? c : null;
}

export const cardFields = (c: any) => ({
  stripe_customer_id: c.stripe_customer_id, stripe_payment_method_id: c.stripe_payment_method_id, card_brand: c.card_brand, card_last4: c.card_last4,
});

// The deposit a card is still needed for: the book is out, or damage can still be reported.
const needed = (d: any) => ['saved', 'charging', ...OPEN].includes(d.status) || canReportDamage(d);
const depositsOf = async (entities: any, email: string) => (await entities.Deposit.filter({ borrower_email: lower(email) }, '-created_date', 500)).filter((d: any) => d.stripe_payment_method_id);

// Removes from Stripe every card of theirs that isn't `keep` and that no deposit still needs.
async function dropUnused(entities: any, email: string, cards: any[], keep: string | null, stripe: any) {
  const deposits = await depositsOf(entities, email);
  const inUse = new Set([keep, ...deposits.filter(needed).map((d: any) => d.stripe_payment_method_id)]);
  const ids = new Set([...cards, ...deposits].map((x: any) => x.stripe_payment_method_id));
  for (const id of ids) {
    if (inUse.has(id)) continue;
    try { await stripe('POST', `payment_methods/${encodeURIComponent(id)}/detach`, {}); }
    catch (e) { if (!e?.stripe || (e.status !== 404 && !/not attached/i.test(e.message))) throw e; } // gone already
  }
}

// The Stripe page where they save a card, or another one in its place.
export async function startProfileCard(api: any, user: any, stripe: any = stripeApi) {
  const email = lower(user.email);
  let customer = (await savedCard(api.asServiceRole.entities, email))?.stripe_customer_id;
  if (!customer) {
    customer = (await stripe('POST', 'customers', { email: hasInbox(email) ? email : undefined, name: user.full_name || undefined, metadata: { user_email: email } })).id;
  }
  const { t } = emailKit(await emailLang(api, email));
  const damage = damageCovered();
  const agree = [
    t("Nothing is charged now. When you borrow a book and the lender asks for a deposit of up to {dollars} or {shekels}, this card is used for it. You agree that Shelf may charge it that amount if the book isn't returned.", { dollars: usualDeposits().usd, shekels: usualDeposits().ils }),
    damage && t('If a book comes back badly damaged, the lender can ask you to pay for another copy. Your card is charged for that only if you agree.'),
  ].filter(Boolean).join(' ');
  const session = await stripe('POST', 'checkout/sessions', {
    mode: 'setup', customer, currency: 'usd', allowed_payment_method_types: { 0: 'card' },
    wallet_options: { link: { display: 'never' } }, // see startCard in deposits.ts
    metadata: { card_for: email, covers_damage: String(damage) },
    setup_intent_data: { metadata: { card_for: email } },
    custom_text: { submit: { message: agree } },
    success_url: `${APP_URL()}/profile?card_session={CHECKOUT_SESSION_ID}#card`,
    cancel_url: `${APP_URL()}/profile#card`,
  });
  return session.url;
}

// A finished Stripe page -> the card is saved, instead of any earlier one. Called by the webhook and
// when they land back on Shelf, whichever comes first. email: whoever is asking, if it's a person.
export async function finishProfileCard(api: any, sessionId: string, email: string | null = null, stripe: any = stripeApi) {
  const { entities } = api.asServiceRole;
  const s = await stripe('GET', `checkout/sessions/${encodeURIComponent(sessionId)}`, { expand: { 0: 'setup_intent.payment_method' } });
  const owner = lower(s.metadata?.card_for);
  if (s.mode !== 'setup' || s.status !== 'complete' || !owner || (email && lower(email) !== owner)) return null;
  const pm = s.setup_intent?.payment_method;
  // Without a customer the card was removed since: a late webhook must not bring it back.
  if (s.setup_intent?.status !== 'succeeded' || !pm?.id || !pm.customer) return null;
  const before = await entities.SavedCard.filter({ user_email: owner });
  const same = before.find((c: any) => c.stripe_payment_method_id === pm.id);
  if (same) return same;
  const card = await keepCard(entities, owner, s, true);
  await dropUnused(entities, owner, before, pm.id, stripe);
  for (const c of before) await entities.SavedCard.delete(c.id);
  return card;
}

async function keepCard(entities: any, email: string, session: any, auto: boolean) {
  const pm = session.setup_intent.payment_method;
  return entities.SavedCard.create({
    user_email: lower(email), stripe_customer_id: typeof session.customer === 'string' ? session.customer : session.customer?.id,
    stripe_payment_method_id: pm.id, card_brand: pm.card?.brand || null, card_last4: pm.card?.last4 || null,
    exp_month: pm.card?.exp_month || null, exp_year: pm.card?.exp_year || null,
    auto, covers_damage: auto && session.metadata?.covers_damage === 'true',
  });
}

// A card saved for one deposit is offered again for the next, unless they already have one.
export async function keepDepositCard(entities: any, email: string, session: any) {
  if (!(await savedCard(entities, email))) await keepCard(entities, email, session, false);
}

// The card was declined, so it's not used or offered again.
export async function forgetDeclined(entities: any, d: any) {
  const cards = await entities.SavedCard.filter({ user_email: lower(d.borrower_email) });
  for (const c of cards) if (c.stripe_payment_method_id === d.stripe_payment_method_id) await entities.SavedCard.delete(c.id);
}

// They don't want us to have it any more. Not while a deposit needs it -> { in_use: the book's title }.
export async function removeCard(entities: any, email: string, stripe: any = stripeApi, { leaving = false } = {}) {
  const cards = await entities.SavedCard.filter({ user_email: lower(email) });
  const ids = cards.map((c: any) => c.stripe_payment_method_id);
  const busy = !leaving && (await depositsOf(entities, email)).find((d: any) => needed(d) && ids.includes(d.stripe_payment_method_id));
  if (busy) return { in_use: busy.book_title };
  await dropUnused(entities, email, cards, null, stripe);
  for (const c of cards) await entities.SavedCard.delete(c.id);
  return { removed: true };
}
