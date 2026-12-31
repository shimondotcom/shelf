// Deposits: a lender can ask for one when lending to someone who isn't a friend, such as
// a stranger from the same group, or to a friend they don't know who only joined with their
// invite link (howKnown). Other friends are never asked.
//
//   requested  the lender approved the loan and asked for a deposit
//   saved      the borrower saved a card with Stripe (nothing is charged or held). At once, when
//              they already have one on their Profile page (savedCards.ts)
//   active     the book was handed over
//   claimed    the lender says it never came back; the borrower has CONTEST_DAYS to answer
//   disputed   the borrower says it was returned; an admin decides, nothing is automatic
//   charging -> charged | charge_failed. The money pays for a replacement copy, which Shelf's
//              owner orders for the lender (tellAdmin), so lenders never need a payout account.
//   released   the book came back; the card can't be charged any more, except for damage the
//              lender reports within a week, where that's covered (damage.ts)
//   cancelled  the request was cancelled, or the lender dropped the deposit
//
// A card is saved rather than held because card holds expire long before a loan ends.
// Off unless DEPOSITS_ENABLED=true and Stripe is set up.
import { partnerOf } from "./household.ts";
import { billingEnabled } from './plans.ts';
import { stripe as stripeApi } from './stripe.ts';
import { callout, esc, link, paragraph, renderEmail } from './emailLayout.ts';
import { emailKit, emailLang, userLang } from './emailLanguage.ts';
import { alertDate, hasInbox, sendAlert } from './whatsappAlerts.ts';
import { personName } from "./groups.ts";
import { cardFields, cardForDeposit, forgetDeclined, keepDepositCard, savedCard } from "./savedCards.ts";
import { canReportDamage, damageSwitchedOn, isDamage, reportUntil } from "./damage.ts";

export const CLAIM_AFTER_DAYS = 14; // days past the due date before a lender can claim
export const CONTEST_DAYS = 7; // days the borrower has to answer before the charge
export const DEFAULT_LOAN_DAYS = 30; // when a request has no due date
const LONG_DATE: any = { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' };

// Amounts are in the currency's smallest unit (cents, agorot).
export const CURRENCIES = {
  usd: { min: 500, max: 10000, suggested: 2000, symbol: '$' },
  ils: { min: 2000, max: 35000, suggested: 7000, symbol: '₪' },
};

// Statuses where the book is out and the card could still end up being charged.
export const OPEN = ['active', 'claimed', 'disputed', 'charge_failed'];

const APP_URL = () => (Deno.env.get('APP_URL') || 'https://shelf.is').replace(/\/+$/, '');
const lower = (s: any) => String(s || '').trim().toLowerCase();
const DAY = 24 * 60 * 60 * 1000;
const dayOnly = (d: any) => String(d || '').slice(0, 10);
export const addDays = (date: any, n: number) => new Date(new Date(dayOnly(date)).getTime() + n * DAY).toISOString().slice(0, 10);

export const depositUrl = (id: string) => `${APP_URL()}/deposit/${id}`;

export function depositsEnabled(): boolean {
  return Deno.env.get('DEPOSITS_ENABLED') === 'true' && billingEnabled();
}

// New deposits also cover a book that comes back badly damaged (damage.ts).
export const damageCovered = (): boolean => depositsEnabled() && damageSwitchedOn();

export function money(amount: number, currency: string): string {
  const symbol = CURRENCIES[currency]?.symbol || `${currency.toUpperCase()} `;
  return `${symbol}${(amount / 100).toFixed(amount % 100 ? 2 : 0)}`;
}

// Shekels for Hebrew speakers and Israeli numbers, dollars for everyone else.
export function currencyFor(user: any): string {
  const phone = String(user?.phone_number || '').replace(/[^\d+]/g, '');
  return userLang(user) === 'he' || /^\+?972/.test(phone) ? 'ils' : 'usd';
}

// A whole-number amount as people type it (70) -> smallest unit, or an error to show.
export function parseAmount(value: any, currency: string) {
  const c = CURRENCIES[currency];
  const amount = Math.round(Number(value) * 100);
  if (!Number.isFinite(amount) || amount < c.min || amount > c.max) {
    return { error: `A deposit can be between ${money(c.min, currency)} and ${money(c.max, currency)}.` };
  }
  return { amount };
}

// How well a lender knows someone who asks for a book:
//   'friend'    friends, so no deposit
//   'unsure'    friends only because this person used the lender's invite link, and the lender
//               hasn't said yet whether they know them. They're asked before they approve.
//   'unknown'   the same, and the lender said no. Treated like someone who isn't a friend.
//   'stranger'  not friends
// Someone who asked as a reader nearby (`nearby` on the request, shared/nearby.ts) is a stranger too, but there
// a deposit is what happens unless the lender takes it off, on the Lending page and in server/agent/know.js.
// The answer is the lender's alone: never let the borrower see it or the difference it makes.
// Two people who share a shelf lend together, so a friend of one of them is a friend.
export async function howKnown(entities: any, lender: string, borrower: string): Promise<string> {
  const known = await knownBy(entities, lender, borrower);
  if (known === 'friend') return known;
  const partner = await partnerOf(entities, lender);
  return partner && await knownBy(entities, partner, borrower) === 'friend' ? 'friend' : known;
}

async function knownBy(entities: any, lender: string, borrower: string): Promise<string> {
  const [x, y] = [lower(lender), lower(borrower)];
  const [sent, received] = await Promise.all([
    entities.Connection.filter({ requester_email: { $in: [x, lender] }, status: 'accepted' }),
    entities.Connection.filter({ recipient_email: { $in: [x, lender] }, status: 'accepted' }),
  ]);
  const between = [
    ...sent.filter((c: any) => lower(c.recipient_email) === y).map((c: any) => c.via_link === 'requester'),
    ...received.filter((c: any) => lower(c.requester_email) === y).map((c: any) => c.via_link === 'recipient'),
  ];
  if (!between.length) return 'stranger';
  if (between.includes(false)) return 'friend';
  const [said] = await entities.KnownPerson.filter({ lender_email: x, borrower_email: y }, '-updated_date', 1);
  return !said ? 'unsure' : said.knows ? 'friend' : 'unknown';
}

// The lender's answer to "Do you know them?". They can change it.
export async function sayKnown(entities: any, lender: string, borrower: string, knows: boolean) {
  const pair = { lender_email: lower(lender), borrower_email: lower(borrower) };
  const [said] = await entities.KnownPerson.filter(pair, '-updated_date', 1);
  return said ? entities.KnownPerson.update(said.id, { knows }) : entities.KnownPerson.create({ ...pair, knows });
}

export async function depositForRequest(entities: any, requestId: string) {
  const rows = await entities.Deposit.filter({ lending_request_id: requestId }, '-created_date', 1);
  return rows[0] || null;
}

// The deposit covering the loan a book is out on right now, if there is one.
export async function openDepositForBook(entities: any, book: any) {
  const rows = await entities.Deposit.filter({ book_id: book.id, status: { $in: OPEN } }, '-created_date', 5);
  // A report of damage is about an earlier loan of the same book.
  return rows.find((d: any) => !isDamage(d) && lower(d.borrower_email) === lower(book.borrower_email)) || null;
}

// The book is back: nothing can be charged any more, except for damage reported in time (damage.ts).
export async function releaseForBook(entities: any, bookId: string) {
  const rows = (await entities.Deposit.filter({ book_id: bookId, status: { $in: OPEN } })).filter((d: any) => !isDamage(d));
  const released = [];
  for (const d of rows) released.push(await entities.Deposit.update(d.id, { status: 'released', ...(d.covers_damage && { damage_until: reportUntil() }) }));
  return released;
}

// ---------------------------------------------------------------- messages

// The text of each message, used for the website notification and the email.
const MESSAGES = {
  card_needed: (t: any, v: any) => ({
    title: t('Approved: save a card to pick up the book'),
    text: t('{lender} approved your request for "{title}" and asked for a {amount} deposit. Save a card to go ahead. Nothing is charged unless the book never comes back.', v),
    cta: t('Save a card'),
  }),
  // Their saved card is used, so there's nothing for them to do.
  card_used: (t: any, v: any) => ({
    title: t('Your borrow request was approved'),
    text: t('{lender} approved your request for "{title}" with a {amount} deposit, on your saved card. Nothing is charged unless the book never comes back.', v),
    cta: t('See the deposit'),
  }),
  card_saved: (t: any, v: any) => ({
    title: t('Deposit ready'),
    text: t('{borrower} saved a card for the {amount} deposit on "{title}". You can hand the book over.', v),
    cta: t('See the deposit'),
  }),
  return_reported: (t: any, v: any) => ({
    title: t('Did you get your book back?'),
    text: t('{borrower} says "{title}" is back with you. Mark it as returned to release the deposit.', v),
    cta: t('Confirm the return'),
  }),
  claimed: (t: any, v: any) => ({
    title: t('Your deposit is about to be charged'),
    text: t('{lender} says "{title}" never came back. Your card will be charged {amount} on {due} unless you return the book or tell us you already did.', v),
    cta: t('Answer now'),
  }),
  charged_borrower: (t: any, v: any) => ({
    title: t('Your deposit was charged'),
    text: t('"{title}" wasn\'t returned, so your card was charged {amount} for a new copy. If that\'s a mistake, write to hello@shelf.is.', v),
    cta: t('See the deposit'),
  }),
  charged_lender: (t: any, v: any) => ({
    title: t('The deposit was charged'),
    text: t('{borrower} was charged {amount} for "{title}". We\'ll order you a new copy and write to you to arrange delivery.', v),
    cta: t('See the deposit'),
  }),
  damage_claimed: (t: any, v: any) => ({
    title: t('A book you returned was reported as damaged'),
    text: t('{lender} says "{title}" came back badly damaged and asks you to pay {amount} for another copy. Your card is charged only if you agree. Please answer by {due}.', v),
    cta: t('See the photo and answer'),
  }),
  damage_charged: (t: any, v: any) => ({
    title: t('Your deposit was charged'),
    text: t('You agreed to pay for another copy of "{title}", and your card was charged {amount}.', v),
    cta: t('See the deposit'),
  }),
  damage_settle: (t: any, v: any) => ({
    title: t('About the damage to your book'),
    text: t('{borrower} didn\'t agree to pay for another copy of "{title}", so nothing was charged. Anything more is between the two of you.', v),
    cta: t('See the deposit'),
  }),
  charge_failed: (t: any, v: any) => ({
    title: t('The deposit couldn\'t be charged'),
    text: t('The card saved for "{title}" was declined. We\'ll follow up with {borrower}.', v),
    cta: t('See the deposit'),
  }),
};

const SENT_TO = {
  card_needed: 'borrower', card_used: 'borrower', card_saved: 'lender', return_reported: 'lender', claimed: 'borrower',
  charged_borrower: 'borrower', charged_lender: 'lender', charge_failed: 'lender',
  damage_claimed: 'borrower', damage_charged: 'borrower', damage_settle: 'lender',
};

// The same messages from Dewey (whatsappTemplates.ts). A tapped button carries the last value.
const ALERTS = {
  card_needed: (d: any, v: any) => [v.lender, d.book_title, v.amount, d.id],
  card_used: (d: any, v: any) => [v.lender, d.book_title, v.amount],
  card_saved: (d: any, v: any) => [v.borrower, d.book_title, d.lending_request_id],
  return_reported: (d: any, v: any) => [v.borrower, d.book_title, d.id],
  claimed: (d: any, v: any, lang: string) => [v.lender, d.book_title, v.amount, alertDate(v.due, lang), d.id],
  charged_borrower: (d: any, v: any) => [d.book_title, v.amount],
  charged_lender: (d: any) => [d.book_title],
  damage_claimed: (d: any, v: any, lang: string) => [v.lender, d.book_title, v.amount, alertDate(v.due, lang), d.id],
  damage_charged: (d: any, v: any) => [d.book_title, v.amount],
  damage_settle: (d: any, v: any) => [v.borrower, d.book_title],
};

// Website notification, WhatsApp alert and email. Never throws: a message that fails to send must not
// undo what already happened.
export async function notifyDeposit(api: any, kind: string, d: any) {
  try {
    const to = SENT_TO[kind] === 'borrower' ? d.borrower_email : d.lender_email;
    const chargeOn = d.claimed_at ? addDays(d.claimed_at, CONTEST_DAYS) : '';
    const vars = {
      lender: d.lender_name || 'The owner', borrower: d.borrower_name || 'The borrower',
      title: d.book_title, amount: money(d.amount, d.currency), due: chargeOn,
    };
    const inEnglish = emailKit('en');
    const en = MESSAGES[kind](inEnglish.t, { ...vars, due: chargeOn ? inEnglish.formatDate(chargeOn, LONG_DATE) : '' });
    await api.asServiceRole.entities.Notification.create({
      recipient_email: to, type: `deposit_${kind}`, title: en.title, message: en.text,
      book_id: d.book_id, book_title: d.book_title, deposit_id: d.id, read: false,
    });

    if (ALERTS[kind]) {
      const alerted = await sendAlert(api, to, `deposit_${kind}`, (lang: string) => ALERTS[kind](d, vars, lang), { key: `deposit_${kind}:${d.id}` });
      // Until Meta approves that one, they still hear the yes on WhatsApp.
      if (!alerted && kind === 'card_used') await sendAlert(api, to, 'request_approved', [vars.lender, d.book_title], { key: `request_approved:${d.lending_request_id}` });
    }

    const key = Deno.env.get('RESEND_API_KEY');
    if (!key || !hasInbox(to)) return;
    const { t, subjectLine, formatDate, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, to));
    const book = await api.asServiceRole.entities.Book.get(d.book_id).catch(() => null);
    const name = SENT_TO[kind] === 'borrower' ? d.borrower_name : d.lender_name;
    const m = MESSAGES[kind](t, Object.fromEntries(Object.entries({ ...vars, due: chargeOn ? formatDate(chargeOn, LONG_DATE) : '' }).map(([k, x]) => [k, esc(x)])));
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        from: 'Shelf <hello@shelf.is>', to: [to], subject: subjectLine(m.title),
        html: renderEmail({ preheader: m.title, eyebrow: t('Deposit'), heading: m.title, bodyHtml: greeting(name) + paragraph(m.text) + bookCard({ title: d.book_title, author: book?.author, cover: book?.cover_image }), cta: { label: m.cta, url: depositUrl(d.id) } }),
      }),
    });
    if (!res.ok) console.error('deposit email failed', kind, await res.text());
  } catch (e) {
    console.error('notifyDeposit', kind, e?.message);
  }
}

// The line about the deposit in an ordinary loan email (confirmation, reminders), as HTML.
// Empty when the loan has no deposit. Once the lender reports the book as not returned, the
// emails above take over. Never throws, so a reminder still goes out without it.
export async function depositNote(api: any, book: any, role: 'borrower' | 'lender', { t, formatDate }: any): Promise<string> {
  try {
    if (!depositsEnabled() || !book?.id) return '';
    const d = await openDepositForBook(api.asServiceRole.entities, book);
    if (d?.status !== 'active') return '';
    const amount = esc(money(d.amount, d.currency));
    const from = claimableFrom(d, book);
    const text = role === 'borrower'
      ? t("This loan has a {amount} deposit. Your card is charged only if the book never comes back, and we'd write to you {days} days before.", { amount, days: CONTEST_DAYS })
      : t("This loan has a {amount} deposit. Mark the book as returned when it's back, and the deposit is released. If it never comes back, you can report that from {date}.", { amount, date: esc(formatDate(from, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })) }) + (d.covers_damage ? ` ${t('If it comes back badly damaged, you have a week to report it.')}` : '');
    return callout(`${text} ${link(t('See the deposit'), depositUrl(d.id))}`);
  } catch (e) {
    console.error('depositNote', e?.message);
    return '';
  }
}

// Disputes and failed charges need a person, so they go to the admins' own addresses
// (mail to hello@shelf.is reaches only Shimon).
async function tellAdmin(api: any, subject: string, d: any) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return;
  const admins = await api.asServiceRole.entities.User.filter({ role: 'admin' }).catch(() => []);
  const to = admins.filter((u: any) => !u.disabled && hasInbox(u.email)).map((u: any) => u.email);
  if (!to.length) return console.error('deposit admin email: no admin to tell', subject, d.id);
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from: 'Shelf <hello@shelf.is>', to, subject: `${subject}: ${d.book_title}`,
      html: renderEmail({
        eyebrow: 'Deposit', heading: subject,
        bodyHtml: paragraph(`${esc(personName(d.lender_name, d.lender_email))} lent "${esc(d.book_title)}" to ${esc(personName(d.borrower_name, d.borrower_email))} with a ${money(d.amount, d.currency)} deposit.`)
          + paragraph(`Lender: ${esc(d.lender_email)}. Borrower: ${esc(d.borrower_email)}.`),
        cta: { label: 'Open the deposit', url: depositUrl(d.id) },
      }),
    }),
  }).catch((e) => console.error('deposit admin email', e?.message));
}

// ---------------------------------------------------------------- the steps

// The lender approves a request and asks for a deposit.
export async function askForDeposit(api: any, { request, book, lender, lenderEmail, lenderName, amount: typed }: any) {
  if (!depositsEnabled()) return { error: 'Deposits are not turned on here.', status: 400 };
  const entities = api.asServiceRole.entities;
  if (await howKnown(entities, lenderEmail, request.requester_email) === 'friend') {
    return { error: 'Deposits are only for people you don\'t know.', status: 400 };
  }
  const currency = currencyFor(lender);
  const { amount, error } = parseAmount(typed, currency) as any;
  if (error) return { error, status: 400 };
  const data = {
    lending_request_id: request.id, book_id: book.id, book_title: book.title,
    lender_email: lower(lenderEmail), lender_name: lenderName || null,
    borrower_email: lower(request.requester_email), borrower_name: request.requester_name || null,
    amount, currency, status: 'requested', ...(damageCovered() && { covers_damage: true }),
    due_date: dayOnly(request.due_date) || addDays(new Date().toISOString(), DEFAULT_LOAN_DAYS),
  };
  const card = await cardForDeposit(entities, data);
  return { deposit: await entities.Deposit.create({ ...data, ...(card && { ...cardFields(card), status: 'saved' }) }) };
}

// The Stripe page where the borrower saves a card.
export async function startCard(api: any, d: any, stripe = stripeApi) {
  const entities = api.asServiceRole.entities;
  let customer = d.stripe_customer_id || (await savedCard(entities, d.borrower_email))?.stripe_customer_id;
  if (!customer) {
    const c = await stripe('POST', 'customers', {
      email: hasInbox(d.borrower_email) ? d.borrower_email : undefined, name: d.borrower_name || undefined,
      metadata: { user_email: d.borrower_email },
    });
    customer = c.id;
  }
  if (customer !== d.stripe_customer_id) await entities.Deposit.update(d.id, { stripe_customer_id: customer });
  const { t } = emailKit(await emailLang(api, d.borrower_email));
  const session = await stripe('POST', 'checkout/sessions', {
    mode: 'setup', customer, currency: d.currency, allowed_payment_method_types: { 0: 'card' },
    // Link would also offer bank accounts, which can't be relied on for a later charge.
    wallet_options: { link: { display: 'never' } },
    metadata: { deposit_id: d.id },
    setup_intent_data: { metadata: { deposit_id: d.id } },
    custom_text: { submit: { message: t('Nothing is charged now. By saving this card you agree that Shelf may charge it {amount} if "{title}" is not returned.', { amount: money(d.amount, d.currency), title: String(d.book_title || '').slice(0, 200) }) } },
    success_url: `${depositUrl(d.id)}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: depositUrl(d.id),
  });
  return session.url;
}

// A finished Stripe page -> the deposit is ready. Called by the webhook and when the
// borrower lands back on Shelf, whichever comes first.
export async function finishCard(api: any, sessionId: string, stripe = stripeApi) {
  const entities = api.asServiceRole.entities;
  const s = await stripe('GET', `checkout/sessions/${encodeURIComponent(sessionId)}`, { expand: { 0: 'setup_intent.payment_method' } });
  if (s.mode !== 'setup' || s.status !== 'complete' || !s.metadata?.deposit_id) return null;
  const pm = s.setup_intent?.payment_method;
  if (s.setup_intent?.status !== 'succeeded' || !pm?.id) return null;
  const d = await entities.Deposit.get(s.metadata.deposit_id);
  if (d.status !== 'requested') return d;
  await keepDepositCard(entities, d.borrower_email, s);
  return attachCard(api, d, {
    stripe_customer_id: typeof s.customer === 'string' ? s.customer : s.customer?.id,
    stripe_payment_method_id: pm.id, card_brand: pm.card?.brand || null, card_last4: pm.card?.last4 || null,
  });
}

async function attachCard(api: any, d: any, card: any) {
  const saved = await api.asServiceRole.entities.Deposit.update(d.id, { ...card, status: 'saved' });
  await notifyDeposit(api, 'card_saved', saved);
  return saved;
}

// One tap on the deposit's page, for the card they already have (savedCards.ts).
export async function useSavedCard(api: any, d: any) {
  const card = await savedCard(api.asServiceRole.entities, d.borrower_email);
  if (!card) return null;
  return attachCard(api, d, cardFields(card));
}

// The first day the lender can say the book never came back. Uses the later of the date
// agreed at handover and the book's current one, so an extension counts and moving the
// date earlier doesn't.
export function claimableFrom(d: any, book: any) {
  const due = [dayOnly(d.due_date), dayOnly(book?.due_date)].filter(Boolean).sort().pop();
  return due ? addDays(due, CLAIM_AFTER_DAYS) : null;
}

export const stillOut = (d: any, book: any) =>
  book?.status === 'checked_out' && lower(book.borrower_email) === lower(d.borrower_email);

export async function claim(api: any, d: any, book: any, now = new Date()) {
  const entities = api.asServiceRole.entities;
  if (d.status !== 'active' || !stillOut(d, book)) return { error: 'This deposit can\'t be claimed.', status: 409 };
  const from = claimableFrom(d, book);
  if (!from || now.toISOString().slice(0, 10) < from) return { error: `You can report this book as not returned from ${from}.`, status: 409 };
  // They already said they returned it, so a person has to look at it.
  const disputed = !!d.borrower_returned_at;
  const next = await entities.Deposit.update(d.id, { status: disputed ? 'disputed' : 'claimed', claimed_at: now.toISOString() });
  if (disputed) await tellAdmin(api, 'Deposit dispute', next);
  else await notifyDeposit(api, 'claimed', next);
  return { deposit: next };
}

// The borrower says the book is back. The lender confirms; until then the loan stays open.
export async function reportReturned(api: any, d: any) {
  const wasClaimed = d.status === 'claimed';
  const next = await api.asServiceRole.entities.Deposit.update(d.id, {
    borrower_returned_at: d.borrower_returned_at || new Date().toISOString(),
    ...(wasClaimed ? { status: 'disputed' } : {}),
  });
  if (wasClaimed) await tellAdmin(api, 'Deposit dispute', next);
  if (!d.borrower_returned_at) await notifyDeposit(api, 'return_reported', next);
  return next;
}

// The lender has the book back and reports damage. photo: its path, already saved.
export async function reportDamage(api: any, d: any, { note, photo }: any, now = new Date()) {
  if (!canReportDamage(d, now)) return { error: 'This can\'t be reported any more.', status: 409 };
  const entities = api.asServiceRole.entities;
  const claimed = await entities.Deposit.update(d.id, {
    status: 'claimed', claim_kind: 'damage', claimed_at: now.toISOString(),
    damage_photo: photo, damage_note: String(note || '').trim().slice(0, 500) || null,
  });
  await notifyDeposit(api, 'damage_claimed', claimed);
  return { deposit: claimed };
}

// The borrower said no, or nothing for a week. Shelf takes no side: nothing is charged, and the two
// of them settle it.
export async function settleDamage(api: any, d: any, answer: any = '') {
  const next = await api.asServiceRole.entities.Deposit.update(d.id, { status: 'released', settled_at: new Date().toISOString(), damage_answer: String(answer || '').trim().slice(0, 500) || null });
  await notifyDeposit(api, 'damage_settle', next);
  return next;
}

// Charge the saved card. Safe to call twice: an earlier charge for this deposit is found
// first, and Stripe's idempotency key covers calls that overlap.
export async function charge(api: any, d: any, stripe = stripeApi) {
  const entities = api.asServiceRole.entities;
  const book = await entities.Book.get(d.book_id).catch(() => null);
  const gone = isDamage(d) || stillOut(d, book); // a damaged book is back already
  if (!gone) {
    // Being 'charging' means an earlier attempt may have gone through: check below first.
    if (d.status !== 'charging') return entities.Deposit.update(d.id, { status: 'released' });
  }
  const earlier = await stripe('GET', 'payment_intents', { customer: d.stripe_customer_id, limit: 100 });
  const attempts = (earlier.data || []).filter((p: any) => p.metadata?.deposit_id === d.id);
  let pi = attempts.find((p: any) => p.status === 'succeeded');
  if (!pi && !gone) return entities.Deposit.update(d.id, { status: 'released' });
  if (!pi) {
    await entities.Deposit.update(d.id, { status: 'charging' });
    try {
      pi = await stripe('POST', 'payment_intents', {
        amount: d.amount, currency: d.currency, customer: d.stripe_customer_id,
        payment_method: d.stripe_payment_method_id, allowed_payment_method_types: { 0: 'card' },
        off_session: 'true', confirm: 'true',
        description: `Deposit for a book that ${isDamage(d) ? 'came back damaged' : "wasn't returned"}: ${d.book_title}`.slice(0, 500),
        statement_descriptor_suffix: 'BOOK DEPOSIT',
        metadata: { deposit_id: d.id },
      }, { idempotencyKey: `deposit-${d.id}-${attempts.length}` });
    } catch (e) {
      // No answer from Stripe at all: stay 'charging' and let the next run find out.
      if (!e?.stripe) throw e;
      console.error('deposit charge', d.id, e.message);
    }
  }
  if (pi?.status !== 'succeeded') {
    const failed = await entities.Deposit.update(d.id, { status: 'charge_failed' });
    await forgetDeclined(entities, failed);
    await notifyDeposit(api, 'charge_failed', failed);
    await tellAdmin(api, 'Deposit charge failed', failed);
    return failed;
  }
  const done = await entities.Deposit.update(d.id, { status: 'charged', charged_at: new Date().toISOString(), stripe_payment_intent_id: pi.id });
  await notifyDeposit(api, isDamage(d) ? 'damage_charged' : 'charged_borrower', done);
  await notifyDeposit(api, 'charged_lender', done);
  await tellAdmin(api, 'Deposit charged, lender needs a replacement', done);
  return done;
}

// Daily: charge claims the borrower didn't answer in time. wait(d): leave this one for tomorrow.
export async function chargeDue(api: any, stripe = stripeApi, now = new Date(), wait = async (_d: any) => false) {
  const entities = api.asServiceRole.entities;
  const before = new Date(now.getTime() - CONTEST_DAYS * DAY).toISOString();
  const late = await entities.Deposit.filter({ status: 'claimed', claimed_at: { $lte: before } });
  // Damage is paid for only when the borrower says yes, so silence closes the report.
  for (const d of late.filter(isDamage)) if (!await wait(d)) await settleDamage(api, d);
  const due = [
    ...late.filter((d: any) => !isDamage(d)),
    ...await entities.Deposit.filter({ status: 'charging' }),
  ];
  const results = [];
  for (const d of due) {
    if (await wait(d)) continue;
    try { results.push({ id: d.id, status: (await charge(api, d, stripe)).status }); }
    catch (e) { console.error('chargeDue', d.id, e.message); results.push({ id: d.id, error: e.message }); }
  }
  return results;
}

// What a person may see of a deposit. No Stripe ids, and the lender never sees the card.
export function view(d: any, email: string, book: any = null) {
  const role = lower(d.borrower_email) === lower(email) ? 'borrower' : lower(d.lender_email) === lower(email) ? 'lender' : 'admin';
  return {
    id: d.id, role, status: d.status, lending_request_id: d.lending_request_id,
    book_id: d.book_id, book_title: d.book_title, book_author: book?.author || null, book_cover: book?.cover_image || null,
    lender_name: d.lender_name, borrower_name: d.borrower_name,
    amount: d.amount, currency: d.currency, amount_text: money(d.amount, d.currency),
    covers_damage: !!d.covers_damage, damage: isDamage(d), can_report_damage: role === 'lender' && canReportDamage(d),
    damage_until: canReportDamage(d) ? d.damage_until : null, damage_note: role !== 'admin' && d.damage_note || null, damage_answer: role !== 'admin' && d.damage_answer || null,
    has_photos: role !== 'admin' && !!(d.before_photo || d.damage_photo), has_before_photo: !!d.before_photo,
    due_date: d.due_date, borrower_returned: !!d.borrower_returned_at,
    claimable_from: d.status === 'active' ? claimableFrom(d, book) : null,
    charge_on: d.status === 'claimed' ? addDays(d.claimed_at, CONTEST_DAYS) : null,
    card: role === 'borrower' && d.card_last4 ? { brand: d.card_brand, last4: d.card_last4 } : null,
  };
}
