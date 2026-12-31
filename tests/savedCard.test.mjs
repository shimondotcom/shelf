// The card people save on their Profile page for deposits (functions/shared/savedCards.ts), from asking
// for a stranger's book on the map to the card, on an in-memory database and a stand-in for Stripe.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, {
  SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test', SUPABASE_ANON_KEY: 'test', RESEND_API_KEY: 'test',
  DEPOSITS_ENABLED: 'true', STRIPE_SECRET_KEY: 'sk_test',
});

const tables = {};
const emails = [];
const stripe = { calls: [], sessions: {}, detached: [] };
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const name = k.replace(/^extra->>?/, '');
  const have = row[name] ?? row.extra?.[name] ?? null;
  if (v === 'not.is.null') return have !== null;
  if (v === 'is.null') return have === null;
  if (v.startsWith('eq.')) return String(have ?? '') === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(have));
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(JSON.parse(init.body)); return json({ id: 'e' }); }
  if (url.host === 'api.stripe.com') {
    const path = url.pathname.replace('/v1/', '');
    const body = new URLSearchParams(String(init.body || ''));
    stripe.calls.push([init.method || 'GET', path, body]);
    if (path === 'customers') return json({ id: `cus_${++ids}` });
    if (path === 'checkout/sessions') return json({ id: 'cs', url: `https://checkout.stripe.com/${++ids}` });
    if (path.startsWith('checkout/sessions/')) return json(stripe.sessions[path.split('/').pop()]);
    if (path.endsWith('/detach')) {
      const id = path.split('/')[1];
      stripe.detached.push(id);
      for (const s of Object.values(stripe.sessions)) if (s.setup_intent.payment_method.id === id) s.setup_intent.payment_method.customer = null;
      return json({ id });
    }
    throw new Error(`unexpected ${path}`);
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body, { extra: { ...r.extra, ...body.extra } })); return reply(hits); }
  if (init.method === 'DELETE') { tables[url.pathname.split('/').pop()] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handlers } = await import('../server/registry.js');
const cards = await import('../server/shared/savedCards.js');
const { handleDeposit, readDeposit } = await import('../server/agent/deposit.js');
const { taskDeps } = await import('../server/agent/taskDeps.js');
setRegistry(handlers);
const db = createEntities(admin);

const [SAM, DANA, ARI] = ['sam', 'dana', 'ari'].map((n) => `${n}@x.com`);
const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
const refused = (promise) => promise.then(() => assert.fail('it went through'), (e) => e);
const BAKA = { address: 'Baka, Jerusalem', lat: 31.75, lng: 35.22 };

beforeEach(() => {
  emails.length = stripe.calls.length = stripe.detached.length = 0;
  stripe.sessions = {};
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, {
    users: [
      { id: 'sam', email: SAM, full_name: 'Sam Levi', phone_number: '+972540000001', extra: { share_nearby: true } },
      { id: 'dana', email: DANA, full_name: 'Dana', extra: {} }, { id: 'ari', email: ARI, full_name: 'Ari Katz', extra: {} },
    ],
    libraries: [{ id: 'l1', owner_email: SAM, owner_name: 'Sam Levi', ...BAKA }, { id: 'l2', owner_email: DANA, address: 'Jerusalem', lat: 31.77, lng: 35.21 }],
    books: ['b1', 'b2'].map((id, i) => ({ id, title: ['Dune', 'Emma'][i], status: 'available', library_id: 'l1', owner_email: SAM, owner_name: 'Sam Levi', created_date: '2026-01-01T10:00:00.000Z' }))
      .concat({ id: 'b3', title: 'Kim', status: 'available', library_id: 'l2', owner_email: DANA, created_date: '2026-01-01T10:00:00.000Z' }),
  });
});

const finished = (id, who, pm, more = {}) => {
  stripe.sessions[id] = {
    id, mode: 'setup', status: 'complete', customer: 'cus_d', metadata: { card_for: who, covers_damage: 'false' },
    setup_intent: { status: 'succeeded', payment_method: { id: pm, customer: 'cus_d', card: { brand: 'visa', last4: '4242', exp_month: 5, exp_year: 2090, ...more } } },
  };
};
const save = async (pm = 'pm_1', more) => { finished(`cs_${pm}`, DANA, pm, more); return as(DANA, 'savedCard', { action: 'finish', session_id: `cs_${pm}` }); };
// Dana asks for a book of Sam's, a stranger nearby, and Sam says yes with a deposit.
const borrow = async (book, amount) => {
  await as(DANA, 'requestBook', { book_id: book, borrower_name: 'Dana', due_date: '2027-02-01' });
  const r = tables.lending_requests.at(-1);
  return { r, answer: await as(SAM, 'respondLendingRequest', { request_id: r.id, action: 'approve', deposit_amount: amount }) };
};

test('a stranger\'s book on the map: the request, the deposit, and the page to save a card', async () => {
  const { r, answer } = await borrow('b1', 70);
  assert.deepEqual([r.nearby ?? r.extra?.nearby, r.status, answer.card_ready], [true, 'approved', false]);
  const [d] = tables.deposits;
  assert.deepEqual([d.status, d.borrower_email, d.amount, d.currency], ['requested', DANA, 7000, 'ils']);
  assert.equal(tables.notifications.at(-1).type, 'deposit_card_needed');
  assert.match(emails.at(-1).html, new RegExp(`/deposit/${d.id}`));
  assert.match((await as(DANA, 'depositAction', { deposit_id: d.id, action: 'start_card' })).url, /^https:\/\/checkout\.stripe\.com/);
  // Saving it there also keeps it for next time, but it's offered, not used by itself.
  finished('cs_d', DANA, 'pm_d');
  stripe.sessions.cs_d.metadata = { deposit_id: d.id };
  await as(DANA, 'depositAction', { deposit_id: d.id, action: 'finish_card', session_id: 'cs_d' });
  assert.equal(tables.deposits[0].status, 'saved');
  assert.equal((await as(DANA, 'savedCard')).card.auto, false);
  assert.equal((await borrow('b2', 70)).answer.card_ready, false);
  assert.equal((await as(DANA, 'getMyDeposits', { deposit_id: tables.deposits[1].id })).saved_card.last4, '4242');
});

test('a card is saved once, for whoever it belongs to, and shown without Stripe\'s ids', async () => {
  assert.equal((await as(DANA, 'savedCard')).card, null);
  assert.match((await as(DANA, 'savedCard', { action: 'start' })).url, /checkout/);
  const page = stripe.calls.at(-1)[2];
  assert.equal(page.get('mode'), 'setup');
  assert.equal(page.get('metadata[card_for]'), DANA);
  assert.match(page.get('custom_text[submit][message]'), /up to \$20 or ₪70.*may charge it/);

  finished('cs_1', DANA, 'pm_1');
  assert.equal((await as(ARI, 'savedCard', { action: 'finish', session_id: 'cs_1' })).card, null);
  assert.equal((tables.saved_cards || []).length, 0);
  const { card } = await as(DANA, 'savedCard', { action: 'finish', session_id: 'cs_1' });
  assert.deepEqual(card, { brand: 'visa', last4: '4242', exp_month: 5, exp_year: 2090, auto: true });
  await cards.finishProfileCard({ asServiceRole: { entities: db } }, 'cs_1'); // the webhook, later
  assert.equal(tables.saved_cards.length, 1);
  assert.equal((await as(ARI, 'savedCard')).card, null);

  // Another card replaces it, and a removed one doesn't come back when Stripe repeats itself.
  await save('pm_2', { last4: '1111' });
  assert.deepEqual([tables.saved_cards.length, tables.saved_cards[0].card_last4, stripe.detached], [1, '1111', ['pm_1']]);
  assert.equal((await as(DANA, 'savedCard', { action: 'remove' })).card, null);
  assert.deepEqual(stripe.detached, ['pm_1', 'pm_2']);
  await cards.finishProfileCard({ asServiceRole: { entities: db } }, 'cs_pm_2');
  assert.equal(tables.saved_cards.length, 0);
});

test('the saved card is used for the usual deposit, and both hear it is settled', async () => {
  await save();
  const { answer } = await borrow('b1', 70);
  assert.equal(answer.card_ready, true);
  assert.deepEqual([tables.deposits[0].status, tables.deposits[0].stripe_payment_method_id], ['saved', 'pm_1']);
  assert.equal(tables.notifications.filter((n) => n.recipient_email === DANA).at(-1).type, 'deposit_card_used');
  assert.match(emails.at(-1).html, /on your saved card/);
  assert.equal(tables.notifications.some((n) => n.type === 'deposit_card_needed'), false);
});

test('they are asked first for more than the usual, or with a card that runs out before the book is due', async () => {
  await save();
  assert.equal((await borrow('b1', 71)).answer.card_ready, false);
  assert.equal(tables.deposits[0].status, 'requested');
  await as(DANA, 'depositAction', { deposit_id: tables.deposits[0].id, action: 'use_saved_card' });
  assert.equal(tables.deposits[0].status, 'saved');
  await save('pm_2', { exp_month: 1, exp_year: 2027 });
  assert.equal((await borrow('b2', 70)).answer.card_ready, false);
  // The first deposit still needs the old card, so Stripe keeps it.
  assert.deepEqual(stripe.detached, []);
});

test('a card saved before damage was covered isn\'t used by itself for a deposit that covers it', async () => {
  await save();
  const d = { borrower_email: DANA, amount: 7000, currency: 'ils', due_date: '2027-02-01' };
  assert.ok(await cards.cardForDeposit(db, d));
  assert.equal(await cards.cardForDeposit(db, { ...d, covers_damage: true }), null);
});

test('a card can\'t be removed while a deposit needs it, and can afterwards', async () => {
  await save();
  await borrow('b1', 70);
  const e = await refused(as(DANA, 'savedCard', { action: 'remove' }));
  assert.equal(e.status ?? e.response?.status, 409);
  assert.equal(tables.saved_cards.length, 1);
  assert.deepEqual(stripe.detached, []);
  tables.deposits[0].status = 'released';
  assert.equal((await as(DANA, 'savedCard', { action: 'remove' })).card, null);
  assert.deepEqual(stripe.detached, ['pm_1']);
});

test('a declined card is forgotten', async () => {
  await save();
  await cards.forgetDeclined(db, { borrower_email: DANA, stripe_payment_method_id: 'pm_other' });
  assert.equal(tables.saved_cards.length, 1);
  await cards.forgetDeclined(db, { borrower_email: DANA, stripe_payment_method_id: 'pm_1' });
  assert.equal(tables.saved_cards.length, 0);
});

test('with deposits off there is nothing to save', async () => {
  process.env.DEPOSITS_ENABLED = '';
  assert.deepEqual(await as(DANA, 'savedCard', { action: 'start' }), { enabled: false, card: null });
  process.env.DEPOSITS_ENABLED = 'true';
});

test('Dewey: "card" shows the saved one, and a lender doesn\'t have to wait for it', async () => {
  for (const t of ['card', 'my card', 'remove my card', 'change card', 'save a card', 'my credit card', 'כרטיס', 'להסיר כרטיס']) assert.equal(readDeposit(t)?.kind, 'card', t);
  for (const t of ['who has House of Cards', 'remove The Card', 'a card game book?']) assert.equal(readDeposit(t), null, t);
  let mine = null;
  const deps = { depositState: async () => ({ requests: [], cards: [], out: [], currency: 'usd' }), myCard: async () => mine, signInLink: async (_u, next) => `https://x${next}` };
  const dana = { email: DANA, lang: 'en' };
  assert.match((await handleDeposit(dana, 'card', deps, {})).replies[0], /You can save one.*https:\/\/x\/profile#card\nNothing is charged/);
  mine = { brand: 'visa', last4: '4242' };
  assert.match((await handleDeposit(dana, 'remove my card', deps, {})).replies[0], /Visa 4242\. You can change or remove it here/);

  await save();
  await as(DANA, 'requestBook', { book_id: 'b1', borrower_name: 'Dana' });
  assert.deepEqual(await taskDeps(db).askUsualDeposit({ email: SAM, phone_number: '+972540000001' }, tables.lending_requests[0].id), { amount: '₪70', ready: true, lent: false });
  const ready = await handleDeposit({ email: SAM, lang: 'en' }, 'deposit', { depositState: async () => ({ requests: [{ id: 'r', name: 'Dana', title: 'Dune' }], cards: [], out: [], currency: 'ils' }), askDeposit: async () => ({ status: 'approved', card_ready: true }) }, {});
  assert.match(ready.replies[0], /The ₪70 deposit from Dana is set/);
  assert.equal(ready.replies.length, 2);
});
