// A group's admins hear about new members: on the website at once, on WhatsApp in one message.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 't';

// The clock is set by hand.
const Real = Date;
let clock = Real.parse('2026-12-23T10:00:00Z');
globalThis.Date = class extends Real {
  constructor(...args) { super(...(args.length ? args : [clock])); }
  static now() { return clock; }
};
const at = (iso) => { clock = Real.parse(iso); };

const tables = {};
const sent = [];
let failing = false;
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String(row[k] ?? row.extra?.[k.replace('extra->>', '')] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('gte.')) return have >= v.slice(4);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host.endsWith('twilio.com')) {
    if (!url.pathname.includes('Messages')) return json({ contents: [] });
    if (failing) return json({ message: 'nope' }, 400);
    sent.push(Object.fromEntries(new URLSearchParams(String(init.body))));
    return json({ sid: 'SM1', status: 'queued' }, 201);
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') {
    const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r }));
    if (made.some((m) => rows.some((r) => r.id === m.id))) return json({ code: '23505', message: 'duplicate key value' }, 409);
    rows.push(...made);
    return reply(made);
  }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { hits.forEach((r) => rows.splice(rows.indexOf(r), 1)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
setRegistry((await import('../server/registry.js')).handlers);
const { joinedList } = await import('../server/agent/groupJoins.js');

const NOA = 'noa@example.com'; // both admins
const DANA = 'dana@example.com';
const PEOPLE = ['Reuben', 'Gavriel', 'Omer', 'Ina', 'Sam'];
const mail = (name) => `${name.toLowerCase()}@example.com`;
const joins = (name) => invokeFunction('joinLendingGroup', { action: 'accept_invite', token: `t-${name}` }, { actorEmail: mail(name) });
const run = async (iso) => {
  at(iso);
  const before = sent.length;
  await invokeFunction('sendGroupJoins', {});
  return sent.slice(before).map((m) => `${m.To.slice(-1)}: ${m.Body}`);
};

beforeEach(() => {
  at('2026-12-23T10:00:00Z');
  failing = false;
  sent.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  const phone = (n, user) => ({ id: `l${n}`, user_id: user, phone: `+97254000000${n}` });
  const contact = (n, email) => ({ id: `c${n}`, address: `whatsapp:+97254000000${n}`, sender: 'whatsapp:+12165009420', user_email: email, lang: 'en', last_inbound_at: '2027-01-01T00:00:00Z' });
  Object.assign(tables, {
    users: [
      { id: 'u1', email: NOA, full_name: 'Noa' }, { id: 'u2', email: DANA, full_name: 'Dana', locale: 'he' },
      ...PEOPLE.map((n) => ({ id: n, email: mail(n), full_name: n })),
    ],
    whatsapp_links: [phone(1, 'u1'), phone(2, 'u2')],
    whatsapp_contacts: [contact(1, NOA), contact(2, DANA)],
    lending_groups: [{ id: 'g', name: 'Book Club', join_link_active: true }],
    group_memberships: [
      { id: 'm1', group_id: 'g', user_email: NOA, role: 'admin', status: 'active' },
      { id: 'm2', group_id: 'g', user_email: DANA, role: 'admin', status: 'active' },
    ],
    group_invitations: PEOPLE.map((n) => ({ id: `i-${n}`, token: `t-${n}`, group_id: 'g', status: 'pending', invited_by_email: NOA })),
    notifications: [],
  });
});

test('people who join close together make one message for each admin', async () => {
  await joins('Reuben');
  assert.deepEqual(tables.notifications.map((n) => [n.recipient_email, n.message]), [[NOA, 'Reuben joined "Book Club".'], [DANA, 'Reuben joined "Book Club".']]);
  at('2026-12-23T10:04:00Z');
  await joins('Gavriel');
  assert.deepEqual(await run('2026-12-23T10:10:00Z'), []);
  const messages = await run('2026-12-23T10:20:00Z');
  assert.equal(messages.length, 2);
  assert.equal(messages[0], '1: Reuben and Gavriel joined your group "Book Club". You can see all its members on the group\'s page on Shelf.');
  assert.match(messages[1], /^2: הצטרפות חדשה לקבוצה שלכם/);
  assert.deepEqual(await run('2026-12-23T12:00:00Z'), []);
});

test('a busy group means at most one message an hour', async () => {
  await joins('Reuben');
  assert.equal((await run('2026-12-23T10:10:00Z')).length, 2);
  at('2026-12-23T10:15:00Z');
  await joins('Gavriel');
  assert.deepEqual(await run('2026-12-23T10:30:00Z'), []);
  assert.match((await run('2026-12-23T11:10:00Z'))[0], /^1: Gavriel joined/);
});

test('people who keep coming do not put the message off for more than an hour', async () => {
  for (const [i, name] of PEOPLE.entries()) {
    at(`2026-12-23T10:${String(i * 9 + 15).padStart(2, '0')}:00Z`);
    await joins(name);
  }
  tables.notification_queue.filter((r) => r.payload.membership_id === tables.group_memberships.at(-1).id).forEach((r) => { r.created_date = '2026-12-23T11:14:00Z'; });
  assert.match((await run('2026-12-23T11:15:00Z'))[0], /^1: Reuben, Gavriel, Omer and 2 more joined/);
});

test('the admin who let someone in is not told; the others are', async () => {
  tables.group_join_requests = [{ id: 'r', group_id: 'g', requester_email: mail('Omer'), requester_name: 'Omer', status: 'pending' }];
  await invokeFunction('respondGroupJoinRequest', { request_id: 'r', action: 'approve' }, { actorEmail: NOA });
  assert.deepEqual(tables.notifications.map((n) => [n.recipient_email, n.type]), [[DANA, 'group_joined'], [mail('Omer'), 'group_added']]);
  assert.deepEqual((await run('2026-12-23T10:10:00Z')).map((m) => m[0]), ['2']);
});

test('nothing about someone who left again, nor to someone who wants email or is no longer admin', async () => {
  await joins('Reuben');
  tables.group_memberships.at(-1).status = 'left';
  assert.deepEqual(await run('2026-12-23T10:10:00Z'), []);
  await joins('Gavriel');
  tables.users[0].alert_channel = 'email';
  tables.group_memberships[1].role = 'member';
  assert.deepEqual(await run('2026-12-23T10:20:00Z'), []);
  assert.ok(tables.notification_queue.every((r) => r.status === 'skipped'));
});

test('leaving and joining again is told once', async () => {
  await joins('Reuben');
  await run('2026-12-23T10:10:00Z');
  tables.group_memberships.at(-1).status = 'left';
  tables.group_invitations[0].status = 'pending';
  await joins('Reuben');
  assert.deepEqual(await run('2026-12-23T12:00:00Z'), []);
});

test('it waits for Shabbat to end, then says everyone at once', async () => {
  at('2026-12-25T15:00:00Z');
  await joins('Reuben');
  assert.deepEqual(await run('2026-12-25T15:10:00Z'), []);
  at('2026-12-26T09:00:00Z');
  await joins('Gavriel');
  assert.deepEqual(await run('2026-12-26T14:00:00Z'), []);
  assert.match((await run('2026-12-26T16:00:00Z'))[0], /^1: Reuben and Gavriel joined/);
});

test('a message that failed is tried again for a day', async () => {
  await joins('Reuben');
  failing = true;
  assert.deepEqual(await run('2026-12-23T10:10:00Z'), []);
  failing = false;
  assert.equal((await run('2026-12-23T10:20:00Z')).length, 2);
  await joins('Gavriel');
  failing = true;
  await run('2026-12-24T12:00:00Z');
  failing = false;
  assert.deepEqual(await run('2026-12-24T12:10:00Z'), []);
});

test('names are shortened and never an email address', async () => {
  assert.equal(joinedList(['Noa'], 'en'), 'Noa');
  assert.equal(joinedList(['Noa', 'A member', 'Sam'], 'en'), 'Noa, A member, and Sam');
  assert.ok(joinedList(['a', 'b', 'c', 'd'].map((x) => x.repeat(300)), 'en').length < 200);
  tables.users.find((u) => u.id === 'Reuben').full_name = mail('Reuben');
  await joins('Reuben');
  assert.match((await run('2026-12-23T10:10:00Z'))[0], /^1: A member joined/);
  assert.doesNotMatch(tables.notifications[0].message, /@/);
});
