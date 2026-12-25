import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // the Deno.env shim the ported code reads
const { deleteAccountData, deleteDeweyPictures, endSubscription } = await import('../server/extra/accountData.js');

const matches = (row, q) => Object.entries(q).every(([k, v]) =>
  v?.$in ? v.$in.includes(row[k]) : v?.$regex ? String(row[k] || '').toLowerCase().includes(v.$regex) : row[k] === v);

// In-memory entities; tables not given start empty.
function world(tables) {
  const db = new Proxy({}, {
    get: (_, name) => ({
      filter: async (q) => (tables[name] ||= []).filter((r) => matches(r, q)),
      deleteMany: async (q) => { tables[name] = (tables[name] || []).filter((r) => !matches(r, q)); },
      create: async (d) => { (tables[name] ||= []).push(d); },
      update: async (id, d) => Object.assign(tables[name].find((r) => r.id === id), d),
    }),
  });
  return { db, tables, ids: (name) => (tables[name] || []).map((r) => r.id) };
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

test('the pictures Dewey made go too, however many', async () => {
  let files = Array.from({ length: 130 }, (_, i) => `agent/u1/${i}.jpg`).concat('agent/u2/theirs.jpg');
  const bucket = {
    list: async (folder, { limit }) => ({ data: files.filter((f) => f.startsWith(`${folder}/`)).slice(0, limit).map((f) => ({ name: f.split('/').pop() })) }),
    remove: async (paths) => { files = files.filter((f) => !paths.includes(f)); return { data: paths }; },
  };
  await deleteDeweyPictures(bucket, { id: 'u1' });
  assert.deepEqual(files, ['agent/u2/theirs.jpg']);
  await assert.rejects(deleteDeweyPictures({ ...bucket, list: async () => ({ error: { message: 'offline' } }) }, { id: 'u1' }));
});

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

test('a group whose only admin leaves goes to the longest-standing member', async () => {
  const member = (id, group_id, user, role, joined_at, status = 'active') => ({ id, group_id, user_email: `${user}@x.com`, role, joined_at, status });
  const w = world({
    LendingGroup: [
      { id: 'g1', name: 'Club', owner_email: 'dana@x.com', owner_name: 'Dana', join_link_active: true },
      { id: 'g2', name: 'Two admins', owner_email: 'sam@x.com', join_link_active: true },
      { id: 'g3', name: 'Alone', owner_email: 'dana@x.com', join_link_active: true },
    ],
    GroupMembership: [
      member('d1', 'g1', 'dana', 'admin', '2026-01-01'), member('new', 'g1', 'new', 'member', '2026-05-01'),
      member('old', 'g1', 'old', 'member', '2026-02-01'), member('gone', 'g1', 'gone', 'member', '2026-01-02', 'left'),
      member('d2', 'g2', 'dana', 'admin', '2026-01-01'), member('sam', 'g2', 'sam', 'admin', '2026-03-01'), member('kim', 'g2', 'kim', 'member', '2026-02-01'),
      member('d3', 'g3', 'dana', 'admin', '2026-01-01'),
    ],
    GroupInvitation: [{ id: 'i1', group_id: 'g3', status: 'pending' }, { id: 'i2', group_id: 'g1', status: 'pending' }],
  });
  await deleteAccountData(w.db, 'dana@x.com');
  const { GroupMembership, LendingGroup, GroupInvitation, Notification } = w.tables;
  assert.deepEqual(GroupMembership.map((m) => `${m.id} ${m.role}`), ['new member', 'old admin', 'gone member', 'sam admin', 'kim member']);
  assert.deepEqual(LendingGroup.map((g) => [g.id, g.owner_email, g.join_link_active]), [['g1', null, true], ['g2', 'sam@x.com', true], ['g3', null, false]]);
  assert.deepEqual(GroupInvitation.map((i) => i.status), ['cancelled', 'pending']);
  assert.deepEqual(Notification.map((n) => [n.recipient_email, n.type]), [['old@x.com', 'group_admin']]);
});
