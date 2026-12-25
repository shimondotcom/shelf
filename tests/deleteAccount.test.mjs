import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // the Deno.env shim the ported code reads
const { deleteAccountData, endSubscription } = await import('../server/extra/accountData.js');

const matches = (row, q) => Object.entries(q).every(([k, v]) =>
  v?.$in ? v.$in.includes(row[k]) : v?.$regex ? String(row[k] || '').toLowerCase().includes(v.$regex) : row[k] === v);

// In-memory entities; tables not given start empty.
function world(tables) {
  const db = new Proxy({}, {
    get: (_, name) => ({
      filter: async (q) => (tables[name] ||= []).filter((r) => matches(r, q)),
      deleteMany: async (q) => { tables[name] = (tables[name] || []).filter((r) => !matches(r, q)); },
      update: async (id, d) => Object.assign(tables[name].find((r) => r.id === id), d),
    }),
  });
  return { db, ids: (name) => (tables[name] || []).map((r) => r.id) };
}

test('deleting an account takes the shelves and leaves what belongs to others', async () => {
  const w = world({
    Library: [{ id: 'mine', owner_email: 'Dana@x.com' }, { id: 'other', owner_email: 'notdana@x.com' }],
    Book: [
      { id: 'b1', owner_email: 'Dana@x.com', library_id: 'mine' },
      { id: 'b2', library_id: 'mine' },
      { id: 'borrowed', owner_email: 'notdana@x.com', library_id: 'other', borrower_email: 'dana@x.com' },
    ],
    LendingHistory: [
      { id: 'out', library_id: 'mine', status: 'out' },
      { id: 'finished', library_id: 'mine', status: 'returned_on_time' },
      { id: 'i-borrowed', library_id: 'other', borrower_email: 'dana@x.com', status: 'out' },
    ],
    Connection: [
      { id: 'c1', requester_email: 'dana@x.com', recipient_email: 'sam@x.com' },
      { id: 'c2', requester_email: 'sam@x.com', recipient_email: 'dana@x.com' },
      { id: 'c3', requester_email: 'sam@x.com', recipient_email: 'notdana@x.com' },
    ],
    GroupMembership: [{ id: 'm1', user_email: 'dana@x.com' }, { id: 'm2', user_email: 'sam@x.com' }],
    EmailPreference: [{ id: 'e1', email: 'dana@x.com', all_unsubscribed: true }],
  });
  await deleteAccountData(w.db, 'dana@x.com');
  assert.deepEqual(w.ids('Library'), ['other']);
  assert.deepEqual(w.ids('Book'), ['borrowed']);
  assert.deepEqual(w.ids('LendingHistory'), ['finished', 'i-borrowed']);
  assert.deepEqual(w.ids('Connection'), ['c3']);
  assert.deepEqual(w.ids('GroupMembership'), ['m2']);
  assert.deepEqual(w.ids('EmailPreference'), ['e1']);
});

test('an account without an email deletes nothing', async () => {
  const w = world({ Book: [{ id: 'b1', owner_email: null }] });
  await assert.rejects(deleteAccountData(w.db, ''));
  assert.deepEqual(w.ids('Book'), ['b1']);
});

const plus = (extra = {}) => ({ id: 's1', user_email: 'dana@x.com', status: 'active', stripe_subscription_id: 'sub_1', ...extra });
const run = async (sub, stripe) => {
  const calls = [];
  const w = world({ Subscription: [sub] });
  const error = await endSubscription(w.db, 'Dana@x.com', async (method, path) => { calls.push(`${method} ${path}`); return stripe(method); })
    .then(() => null, (e) => e);
  return { calls, error, status: sub.status };
};

test('a paid plan is cancelled in Stripe', async () => {
  assert.deepEqual(await run(plus(), async () => ({ status: 'canceled' })),
    { calls: ['DELETE subscriptions/sub_1'], error: null, status: 'canceled' });
});

test('a complimentary or ended plan never calls Stripe', async () => {
  assert.deepEqual((await run(plus({ stripe_subscription_id: null }), async () => ({}))).calls, []);
  assert.deepEqual((await run(plus({ status: 'canceled' }), async () => ({}))).calls, []);
});

test('deleting stops when Stripe cannot cancel, unless the plan already ended', async () => {
  const failing = (now) => async (method) => { if (method === 'DELETE') throw new Error('no'); return now(); };
  const stuck = await run(plus(), failing(() => ({ status: 'active' })));
  assert.equal(stuck.error.message, 'no');
  assert.equal(stuck.status, 'active');
  assert.ok((await run(plus(), failing(() => { throw new Error('offline'); }))).error);
  assert.equal((await run(plus(), failing(() => ({ status: 'canceled' })))).status, 'canceled');
  assert.equal((await run(plus(), failing(() => { throw Object.assign(new Error('gone'), { stripe: { code: 'resource_missing' } }); }))).status, 'canceled');
});
