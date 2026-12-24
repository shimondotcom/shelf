import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.DEPOSITS_ENABLED = 'true';
delete process.env.RESEND_API_KEY;

await import('../server/client.js');
const dep = await import('../server/shared/deposits.js');
const { readDeposit, handleDeposit } = await import('../server/agent/deposit.js');
const { depositButton, lendButton, handleAlertReply } = await import('../server/agent/alerts.js');

const matches = (row, q) => Object.entries(q).every(([k, v]) => {
  if (v === null || typeof v !== 'object') return row[k] === v;
  if ('$in' in v) return v.$in.includes(row[k]);
  if ('$ne' in v) return (row[k] ?? null) !== v.$ne;
  if ('$lte' in v) return row[k] <= v.$lte;
  throw new Error(`unsupported ${JSON.stringify(v)}`);
});
function memory(seed = {}) {
  const tables = {};
  let n = 0;
  return new Proxy({}, {
    get: (_, name) => {
      const rows = (tables[name] ||= (seed[name] || []).map((r) => ({ ...r })));
      return {
        rows,
        filter: async (q) => rows.filter((r) => matches(r, q)).map((r) => ({ ...r })),
        get: async (id) => { const r = rows.find((x) => x.id === id); if (!r) throw new Error('not found'); return { ...r }; },
        create: async (d) => { const r = { id: `r${++n}`, ...d }; rows.push(r); return { ...r }; },
        update: async (id, d) => ({ ...Object.assign(rows.find((r) => r.id === id), d) }),
      };
    },
  });
}
const apiFor = (entities) => ({ asServiceRole: { entities } });

const lender = { id: 'u1', email: 'dana@example.com', locale: 'he' };
const request = { id: 'req1', requester_email: 'sam@example.com', requester_name: 'Sam', due_date: '2026-12-01' };
const book = { id: 'b1', title: 'Piranesi', status: 'checked_out', borrower_email: 'sam@example.com', due_date: '2026-12-01' };
const active = {
  id: 'd1', status: 'active', book_id: 'b1', book_title: 'Piranesi', lending_request_id: 'req1', lender_email: lender.email, borrower_email: 'sam@example.com',
  borrower_name: 'Sam', amount: 7000, currency: 'ils', due_date: '2026-12-01', stripe_customer_id: 'cus_1', stripe_payment_method_id: 'pm_1',
};
const ask = (entities, amount) => dep.askForDeposit(apiFor(entities), { request, book, lender, lenderEmail: lender.email, lenderName: 'Dana', amount });

// A stand-in for Stripe that remembers charges and honours idempotency keys.
function fakeStripe({ decline = false, offline = false } = {}) {
  const intents = [];
  const keys = new Map();
  const fn = async (method, path, params, opts = {}) => {
    // Stripe refuses this since API version 2026-09-30.
    if (method === 'POST' && params?.payment_method_types) throw Object.assign(new Error('payment_method_types is no longer supported'), { stripe: {} });
    if (method === 'GET' && path === 'payment_intents') return { data: intents };
    if (method === 'POST' && path === 'payment_intents') {
      if (keys.has(opts.idempotencyKey)) return keys.get(opts.idempotencyKey);
      const pi = { id: `pi_${intents.length + 1}`, ...params, status: decline ? 'requires_payment_method' : 'succeeded' };
      intents.push(pi); keys.set(opts.idempotencyKey, pi);
      if (offline) throw new Error('fetch failed');
      if (decline) throw Object.assign(new Error('Your card was declined.'), { stripe: { code: 'card_declined' } });
      return pi;
    }
    throw new Error(`unexpected ${method} ${path}`);
  };
  fn.intents = intents;
  return fn;
}

test('friends are never asked, strangers are, within the limits', async () => {
  const friends = memory({ Connection: [{ requester_email: 'sam@example.com', recipient_email: 'dana@example.com', status: 'accepted' }] });
  assert.match((await ask(friends, 70)).error, /aren't your friends/);
  const e = memory();
  assert.match((await ask(e, 5)).error, /₪20 and ₪350/);
  assert.match((await ask(e, 'x')).error, /between/);
  const { deposit } = await ask(e, 70);
  assert.equal(deposit.amount, 7000);
  assert.equal(deposit.currency, 'ils');
  assert.equal(deposit.status, 'requested');
});

test('off unless turned on and Stripe is set up', () => {
  assert.equal(dep.depositsEnabled(), true);
  process.env.DEPOSITS_ENABLED = '';
  assert.equal(dep.depositsEnabled(), false);
  process.env.DEPOSITS_ENABLED = 'true';
});

test('shekels for Israeli numbers and Hebrew, dollars otherwise', () => {
  assert.equal(dep.currencyFor({ phone_number: '+972 54-123-4567' }), 'ils');
  assert.equal(dep.currencyFor({ locale: 'he' }), 'ils');
  assert.equal(dep.currencyFor({ phone_number: '+1 555 123 4567' }), 'usd');
});

test('the Stripe page saves a card, only a card, and charges nothing', async () => {
  const e = memory({ Deposit: [{ ...active, status: 'requested', stripe_customer_id: null, stripe_payment_method_id: null }] });
  const sent = {};
  const stripe = async (method, path, params) => { sent[path] = params; return { id: 'cus_1', url: 'https://checkout.stripe.com/x' }; };
  assert.equal(await dep.startCard(apiFor(e), e.Deposit.rows[0], stripe), 'https://checkout.stripe.com/x');
  const s = sent['checkout/sessions'];
  assert.equal(s.mode, 'setup');
  assert.equal(s.customer, 'cus_1');
  assert.deepEqual(s.allowed_payment_method_types, { 0: 'card' });
  assert.equal('payment_method_types' in s, false); // removed by Stripe in 2026-09-30
});

test('a finished Stripe page saves the card once; an unfinished one does nothing', async () => {
  const e = memory({ Deposit: [{ ...active, status: 'requested', stripe_payment_method_id: null }] });
  const session = { mode: 'setup', status: 'open', customer: 'cus_1', metadata: { deposit_id: 'd1' }, setup_intent: { status: 'requires_payment_method' } };
  const stripe = async () => session;
  assert.equal(await dep.finishCard(apiFor(e), 'cs_1', stripe), null);
  assert.equal(e.Deposit.rows[0].status, 'requested');
  Object.assign(session, { status: 'complete', setup_intent: { status: 'succeeded', payment_method: { id: 'pm_9', card: { brand: 'visa', last4: '4242' } } } });
  await dep.finishCard(apiFor(e), 'cs_1', stripe);
  await dep.finishCard(apiFor(e), 'cs_1', stripe);
  assert.equal(e.Deposit.rows[0].status, 'saved');
  assert.equal(e.Deposit.rows[0].stripe_payment_method_id, 'pm_9');
  assert.equal(e.Notification.rows.length, 1);
});

test('a claim needs 14 days past the later due date, and a book that is still out', async () => {
  const at = (d) => new Date(`${d}T12:00:00Z`);
  const run = (b, now, d = active) => { const e = memory({ Deposit: [d] }); return dep.claim(apiFor(e), d, b, at(now)); };
  assert.match((await run(book, '2026-12-14')).error, /2026-12-15/);
  assert.equal((await run(book, '2026-12-15')).deposit.status, 'claimed');
  assert.match((await run({ ...book, due_date: '2026-12-20' }, '2026-12-15')).error, /2027-01-03/); // extended
  assert.match((await run({ ...book, due_date: '2026-01-01' }, '2026-12-01')).error, /2026-12-15/); // moved earlier
  assert.ok((await run({ ...book, status: 'available', borrower_email: null }, '2026-12-15')).error);
  assert.ok((await run({ ...book, borrower_email: 'else@example.com' }, '2026-12-15')).error);
  assert.equal((await run(book, '2026-12-15', { ...active, borrower_returned_at: 'x' })).deposit.status, 'disputed');
});

test('unanswered claims are charged after a week, exactly once', async () => {
  const claimed = { ...active, status: 'claimed', claimed_at: '2026-12-15T12:00:00.000Z' };
  const e = memory({ Deposit: [claimed], Book: [book] });
  const stripe = fakeStripe();
  await dep.chargeDue(apiFor(e), stripe, new Date('2026-12-22T11:00:00Z'));
  assert.equal(stripe.intents.length, 0);
  await dep.chargeDue(apiFor(e), stripe, new Date('2026-12-22T13:00:00Z'));
  await dep.chargeDue(apiFor(e), stripe, new Date('2026-12-23T13:00:00Z'));
  assert.equal(stripe.intents.length, 1);
  assert.equal(stripe.intents[0].amount, 7000);
  assert.equal(e.Deposit.rows[0].status, 'charged');
});

test('a claim the borrower answers is never charged automatically', async () => {
  const claimed = { ...active, status: 'claimed', claimed_at: '2026-12-15T12:00:00.000Z' };
  const e = memory({ Deposit: [claimed], Book: [book] });
  assert.equal((await dep.reportReturned(apiFor(e), claimed)).status, 'disputed');
  const stripe = fakeStripe();
  await dep.chargeDue(apiFor(e), stripe, new Date('2027-02-01'));
  assert.equal(stripe.intents.length, 0);
});

test('a returned book releases the deposit instead of charging it', async () => {
  const claimed = { ...active, status: 'claimed', claimed_at: '2026-12-15T12:00:00.000Z' };
  const e = memory({ Deposit: [claimed], Book: [{ ...book, status: 'available', borrower_email: null }] });
  const stripe = fakeStripe();
  await dep.chargeDue(apiFor(e), stripe, new Date('2027-02-01'));
  assert.equal(stripe.intents.length, 0);
  assert.equal(e.Deposit.rows[0].status, 'released');
});

test('a charge whose answer was lost is found again, not repeated', async () => {
  const claimed = { ...active, status: 'claimed', claimed_at: '2026-12-15T12:00:00.000Z' };
  const e = memory({ Deposit: [claimed], Book: [book] });
  const stripe = fakeStripe({ offline: true });
  await dep.chargeDue(apiFor(e), stripe, new Date('2027-01-01'));
  assert.equal(e.Deposit.rows[0].status, 'charging');
  await dep.chargeDue(apiFor(e), stripe, new Date('2027-01-02'));
  assert.equal(stripe.intents.length, 1);
  assert.equal(e.Deposit.rows[0].status, 'charged');
});

test('a declined card is marked failed and left for a person', async () => {
  const claimed = { ...active, status: 'claimed', claimed_at: '2026-12-15T12:00:00.000Z' };
  const e = memory({ Deposit: [claimed], Book: [book] });
  const stripe = fakeStripe({ decline: true });
  await dep.chargeDue(apiFor(e), stripe, new Date('2027-01-01'));
  await dep.chargeDue(apiFor(e), stripe, new Date('2027-01-02'));
  assert.equal(stripe.intents.length, 1);
  assert.equal(e.Deposit.rows[0].status, 'charge_failed');
});

test('nobody sees Stripe ids, and only the borrower sees the card', () => {
  const d = { ...active, card_brand: 'visa', card_last4: '4242' };
  assert.deepEqual(dep.view(d, 'sam@example.com', book).card, { brand: 'visa', last4: '4242' });
  assert.equal(dep.view(d, lender.email, book).card, null);
  assert.doesNotMatch(JSON.stringify(dep.view(d, lender.email, book)), /cus_1|pm_1/);
});

test('Dewey understands deposits typed in the chat', () => {
  assert.deepEqual(readDeposit('deposit'), { kind: 'ask', amount: null });
  assert.deepEqual(readDeposit('Yes, with a deposit of ₪100'), { kind: 'ask', amount: 100 });
  assert.deepEqual(readDeposit('פיקדון 80'), { kind: 'ask', amount: 80 });
  assert.equal(readDeposit('card').kind, 'card');
  assert.equal(readDeposit('Sam never returned it').kind, 'not_back');
  for (const t of ['anyone have The Deposit Man?', 'yes', '2', 'who has House of Cards', 'I never read it']) assert.equal(readDeposit(t), null, t);
});

test('Dewey asks for the deposit, or which request when there are several', async () => {
  const asked = [];
  const now = { requests: [{ id: 'a', name: 'Sam', title: 'Piranesi' }], cards: [], out: [], currency: 'ils' };
  const deps = { depositState: async () => now, askDeposit: async (_u, id, sum) => asked.push([id, sum]), signInLink: async (_u, next) => `https://x${next}` };
  assert.match((await handleDeposit(lender, 'deposit', deps, {})).replies[0], /₪70 deposit on Piranesi/);
  now.requests.push({ id: 'b', name: 'Lee', title: 'Emma' });
  const which = await handleDeposit(lender, 'deposit 100', deps, {});
  assert.match(which.replies[0], /2\. Lee, Emma/);
  await handleDeposit(lender, '2', deps, which.state);
  assert.deepEqual(asked, [['a', 70], ['b', 100]]);
  assert.equal(await handleDeposit(lender, 'anyone have Emma?', deps, {}), null);
  now.cards.push({ id: 'd1', title: 'Piranesi', amount: '₪70' });
  assert.match((await handleDeposit(lender, 'card', deps, {})).replies[0], /https:\/\/x\/deposit\/d1/);
  assert.equal(await handleDeposit(lender, 'deposit', { ...deps, depositState: async () => null }, {}), null);
});

test('a number after moving on no longer answers the deposit question', async () => {
  const { handleMessage } = await import('../server/agent/conversation.js');
  const asked = [];
  let state = {};
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = s; },
    depositState: async () => ({ requests: [{ id: 'a', name: 'Sam', title: 'Emma' }, { id: 'b', name: 'Lee', title: 'Dune' }], cards: [], out: [], currency: 'usd' }),
    askDeposit: async (_u, id) => asked.push(id), shelfUrl: () => 'x', signInLink: async () => 'x',
  };
  const say = async (text) => (await handleMessage({ user: lender, text }, deps)).replies[0];
  assert.match(await say('deposit'), /Which request/);
  await say('hello');
  await say('2');
  assert.deepEqual(asked, []);
  await say('פיקדון');
  assert.match(await say('2'), /ביקשתי מ-Lee/);
  assert.deepEqual(asked, ['b']);
});

test('deposit buttons only work for the person they were sent to', async () => {
  assert.deepEqual(lendButton('lend:deposit:req1'), { action: 'deposit', requestId: 'req1' });
  assert.deepEqual(depositButton('deposit:card:d1'), { step: 'card', depositId: 'd1' });
  const entities = memory({ LendingRequest: [{ ...request, book_title: 'Piranesi' }], Deposit: [{ ...active, status: 'requested' }] });
  const invoked = [];
  const deps = { entities, invoke: async (...a) => invoked.push(a), link: async (_u, next) => `https://x${next}` };
  const tap = (user, payload) => handleAlertReply({ user, contact: { lang: 'en' }, text: 'x', payload }, deps);
  const sam = { email: 'sam@example.com' };
  assert.match((await tap(lender, 'lend:deposit:req1'))[0], /₪70/);
  assert.deepEqual(invoked[0][1], { request_id: 'req1', action: 'approve', deposit_amount: 70 });
  assert.match((await tap(sam, 'deposit:card:d1'))[0], /https:\/\/x\/deposit\/d1/);
  assert.match((await tap(lender, 'deposit:card:d1'))[0], /can't find/);
  entities.Deposit.rows[0].status = 'active';
  assert.match((await tap(sam, 'deposit:card:d1'))[0], /already/);
  assert.match((await tap(sam, 'deposit:back:d1'))[0], /can't find/);
  await tap(lender, 'deposit:back:d1');
  assert.equal(invoked[1][0], 'returnBook');
  await tap(sam, 'deposit:returned:d1');
  assert.equal(invoked[2][1].action, 'returned');
});

test('loan emails mention a deposit only while it is active', async () => {
  const { emailKit } = await import('../server/shared/emailLanguage.js');
  const note = (d, role, lang = 'en') => dep.depositNote(apiFor(memory({ Deposit: [d] })), book, role, emailKit(lang));
  const borrower = await note(active, 'borrower');
  assert.match(borrower, /₪70 deposit/);
  assert.match(borrower, /7 days before/);
  assert.match(borrower, /\/deposit\/d1/);
  assert.match(await note(active, 'lender'), /from December 15, 2026/);
  assert.match(await note(active, 'lender', 'he'), /פיקדון/);
  assert.equal(await note({ ...active, status: 'claimed' }, 'borrower'), '');
  assert.equal(await note({ ...active, borrower_email: 'someone@else.com' }, 'borrower'), '');
  assert.equal(await dep.depositNote({}, book, 'borrower', emailKit('en')), '');
  process.env.DEPOSITS_ENABLED = '';
  assert.equal(await note(active, 'borrower'), '');
  process.env.DEPOSITS_ENABLED = 'true';
});
