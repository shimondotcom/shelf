import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // the Deno.env shim the ported code reads
const plans = await import('../server/shared/plans.js');
const { verifySignature } = await import('../api/billing/webhook.js');
const { handleMessage } = await import('../server/agent/conversation.js');

// In-memory stand-in for the service-role entity client.
function fakeEntities({ subscription = null, scans = 0, groups = 0 } = {}) {
  const events = Array.from({ length: scans }, () => ({ kind: 'photo_scan' }));
  return {
    events,
    Subscription: { filter: async () => (subscription ? [subscription] : []) },
    UsageEvent: {
      filter: async (q) => {
        assert.ok(Date.now() - new Date(q.created_date.$gte) <= 24 * 3600 * 1000 + 1000, 'counts only the last day');
        return events.filter((e) => e.kind === q.kind);
      },
      bulkCreate: async (rows) => { events.push(...rows); return rows; },
    },
    LendingGroup: { filter: async () => Array.from({ length: groups }, (_, i) => ({ id: `g${i}` })) },
  };
}

function withStripe(on, fn) {
  const before = process.env.STRIPE_SECRET_KEY;
  if (on) process.env.STRIPE_SECRET_KEY = 'sk_test_x'; else delete process.env.STRIPE_SECRET_KEY;
  return Promise.resolve(fn()).finally(() => {
    if (before === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = before;
  });
}

test('without Stripe keys everything is unlimited and nothing is recorded', () => withStripe(false, async () => {
  const db = fakeEntities({ scans: 500, groups: 9 });
  assert.equal((await plans.planFor(db, 'a@b.c')).plan, 'unlimited');
  assert.equal((await plans.usePhotoScans(db, 'a@b.c', 3)).ok, true);
  assert.equal((await plans.canStartGroup(db, 'a@b.c')).ok, true);
  assert.equal(db.events.length, 500);
}));

test('photo scans are free on every plan, with a daily fair-use cap', () => withStripe(true, async () => {
  const cap = plans.DAILY_SCAN_CAP;
  const db = fakeEntities({ scans: cap - 2 });
  assert.equal((await plans.planFor(db, 'a@b.c')).plan, 'free');
  assert.deepEqual(await plans.usePhotoScans(db, 'A@B.c', 2), { ok: true, used: cap, limit: cap });
  assert.equal(db.events.at(-1).user_email, 'a@b.c');
  assert.deepEqual(await plans.usePhotoScans(db, 'a@b.c', 1), { ok: false, used: cap, limit: cap });
  assert.equal(db.events.length, cap, 'a refused scan is not recorded');
  assert.equal((await plans.usePhotoScans(fakeEntities({ subscription: { status: 'active' }, scans: cap }), 'a@b.c', 1)).ok, false, 'Plus has the same cap');
  assert.equal((await plans.usePhotoScans(fakeEntities({ scans: 31 }), 'a@b.c', 1)).ok, true, 'no monthly limit any more');
}));

test('free plan: one group you run', () => withStripe(true, async () => {
  assert.equal((await plans.canStartGroup(fakeEntities({ groups: 0 }), 'a@b.c')).ok, true);
  assert.equal((await plans.canStartGroup(fakeEntities({ groups: 1 }), 'a@b.c')).ok, false);
}));

test('Plus (and past_due grace) lifts the group limit; canceled does not', () => withStripe(true, async () => {
  for (const status of ['active', 'trialing', 'past_due']) {
    const db = fakeEntities({ subscription: { status }, scans: 100, groups: 5 });
    assert.equal((await plans.planFor(db, 'a@b.c')).plan, 'plus');
    assert.equal((await plans.canStartGroup(db, 'a@b.c')).ok, true);
  }
  for (const status of ['canceled', 'unpaid', 'incomplete']) {
    assert.equal((await plans.planFor(fakeEntities({ subscription: { status } }), 'a@b.c')).plan, 'free');
  }
}));

test('Stripe webhook signatures', () => {
  const secret = 'whsec_test';
  const payload = '{"id":"evt_1"}';
  const now = Date.now();
  const t = Math.floor(now / 1000);
  const sig = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  assert.ok(verifySignature(payload, `t=${t},v1=${sig}`, secret, now));
  assert.ok(verifySignature(payload, `t=${t},v1=deadbeef,v1=${sig}`, secret, now));
  assert.ok(!verifySignature(payload + ' ', `t=${t},v1=${sig}`, secret, now));
  assert.ok(!verifySignature(payload, `t=${t},v1=${sig}`, 'whsec_other', now));
  assert.ok(!verifySignature(payload, `t=${t},v1=${sig}`, secret, now + 10 * 60 * 1000), 'too old');
  assert.ok(!verifySignature(payload, '', secret, now));
});

test('Dewey stops reading photos past the daily cap, without an upsell', async () => {
  let identified = 0;
  let state = {};
  const deps = {
    identify: async () => { identified++; return { books: [] }; },
    lookup: async () => [],
    addBooks: async () => ({ added: [], failed: [] }),
    loadState: async () => state,
    saveState: async (_u, s) => { state = s; },
    shelfUrl: () => 'https://shelf.is/dashboard',
    signInLink: async (_u, next) => `https://shelf.is/auth/link?token_hash=x&next=${encodeURIComponent(next)}`,
    usePhotoScans: async () => ({ ok: false, limit: 100 }),
  };
  const { replies } = await handleMessage({ user: { email: 'a@b.c' }, images: [{ data: 'x' }] }, deps);
  assert.equal(identified, 0);
  assert.match(replies[0], /100 photos today/);
  assert.doesNotMatch(replies[0], /Plus|plan/);

  deps.usePhotoScans = async () => ({ ok: true });
  await handleMessage({ user: { email: 'a@b.c' }, images: [{ data: 'x' }] }, deps);
  assert.equal(identified, 1);
});
