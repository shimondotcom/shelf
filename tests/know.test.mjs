// "Do you know Sam?": asked before a yes to someone who became a friend only through the lender's
// invite link. After a no they can ask for a deposit, and the borrower never hears the answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.DEPOSITS_ENABLED = 'true';
delete process.env.RESEND_API_KEY;
delete process.env.TWILIO_ACCOUNT_SID;

const DANA = 'dana@example.com';
const SAM = 'sam@example.com';
let tables = {};
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String(row[k] ?? row.extra?.[k.replace('extra->>', '')] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (!url.pathname.startsWith('/rest/')) return json({});
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
setRegistry((await import('../server/registry.js')).handlers);
const { handleMessage } = await import('../server/agent/conversation.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { taskDeps } = await import('../server/agent/taskDeps.js');
const { joinByCode } = await import('../server/shared/invites.js');
const { howKnown, sayKnown } = await import('../server/shared/deposits.js');
const { knowButton, readKnow } = await import('../server/agent/know.js');

const db = createEntities(admin);
const dana = { id: 'u1', email: DANA, full_name: 'Dana Cohen', extra: { dewey_code: 'ABCDEFG2' } };
const sam = { id: 'u2', email: SAM, full_name: 'Sam Miller', extra: {} };
const link = (extra = { via_link: 'requester' }) => ({ id: 'c1', status: 'accepted', requester_email: DANA, recipient_email: SAM, extra });
const as = async (email, name, body) => (await invokeFunction(name, body, { actorEmail: email })).data;

test.beforeEach(() => {
  tables = {
    users: [structuredClone(dana), structuredClone(sam)],
    connections: [link()],
    books: [{ id: 'b1', title: 'Six Days: A History', owner_email: DANA, status: 'available' }],
    lending_requests: [{ id: 'r1', status: 'pending', book_id: 'b1', book_title: 'Six Days: A History', owner_email: DANA, requester_email: SAM, requester_name: 'Sam Miller', extra: {} }],
  };
});

test('only the one whose link it was may not know the other', async () => {
  assert.equal(await howKnown(db, DANA, SAM), 'unsure');
  assert.equal(await howKnown(db, SAM, DANA), 'friend');
  await sayKnown(db, 'Dana@example.com', SAM, false);
  assert.equal(await howKnown(db, DANA, SAM), 'unknown');
  await sayKnown(db, DANA, SAM, true);
  assert.equal(await howKnown(db, DANA, SAM), 'friend');
  assert.equal(tables.known_people.length, 1);
  tables.connections = [link({})];
  assert.equal(await howKnown(db, DANA, SAM), 'friend');
  tables.connections = [];
  assert.equal(await howKnown(db, DANA, SAM), 'stranger');
});

test('joining by link is marked, unless the lender had asked to be friends first', async () => {
  tables.connections = [];
  assert.equal((await joinByCode(db, tables.users[1], 'ABCDEFG2')).kind, 'friend');
  assert.equal(await howKnown(db, DANA, SAM), 'unsure');

  tables.connections = [{ ...link({}), status: 'pending' }];
  await joinByCode(db, tables.users[1], 'ABCDEFG2');
  assert.equal(await howKnown(db, DANA, SAM), 'friend');

  tables.connections = [{ id: 'c2', status: 'pending', requester_email: SAM, recipient_email: DANA, extra: {} }];
  await joinByCode(db, tables.users[1], 'ABCDEFG2');
  assert.equal(await howKnown(db, DANA, SAM), 'unsure');
});

test('only the owner can say it, and nothing the borrower can read changes', async () => {
  await assert.rejects(as(SAM, 'respondLendingRequest', { request_id: 'r1', action: 'know', knows: true }), (e) => e.status === 403);
  await assert.rejects(as(DANA, 'respondLendingRequest', { request_id: 'r1', action: 'know' }), (e) => e.status === 400);
  const before = structuredClone([tables.connections, tables.lending_requests, tables.notifications || []]);
  assert.deepEqual(await as(DANA, 'respondLendingRequest', { request_id: 'r1', action: 'know', knows: false }), { known: 'unknown' });
  assert.deepEqual([tables.connections, tables.lending_requests, tables.notifications || []], before);
  assert.deepEqual((await as(DANA, 'getMyDeposits', {})).known, { r1: 'unknown' });
  assert.deepEqual((await as(SAM, 'getMyDeposits', {})).known, {});
});

test('a deposit can be asked for after a no, not after a yes', async () => {
  await sayKnown(db, DANA, SAM, true);
  await assert.rejects(as(DANA, 'respondLendingRequest', { request_id: 'r1', action: 'approve', deposit_amount: 70 }), /don't know/);
  assert.equal(tables.lending_requests[0].status, 'pending');
  await sayKnown(db, DANA, SAM, false);
  await as(DANA, 'respondLendingRequest', { request_id: 'r1', action: 'approve', deposit_amount: 70 });
  assert.equal(tables.lending_requests[0].status, 'approved');
  assert.equal(tables.deposits.length, 1);
});

function chat() {
  let state = {};
  const recorded = [];
  const deps = {
    loadState: async () => structuredClone(state), saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'https://shelf.is/s', classify: async () => ({ intent: 'other', topic: '', title: '', author: '', person: '', how: '', details: '' }),
    findBooks: async () => ({ mine: [], elsewhere: 0 }), myBooks: async () => [],
    ...taskDeps(db), record: async (_u, event) => { recorded.push(event); },
  };
  const send = async (text, payload = '') => (await handleMessage({ user: { id: 'u1', email: DANA }, text, payload }, deps)).replies[0];
  return { send, tap: (payload) => send('tapped', payload), recorded };
}
const texts = (r) => [r.text, r.buttons.map((b) => b.id)];

test('Approve in WhatsApp asks first; yes approves', async () => {
  const contact = { lang: 'en' };
  const answer = () => handleAlertReply({ user: dana, contact, text: 'Approve', payload: 'lend:approve:r1' }, { entities: db, invoke: invokeFunction, send: async () => {} });
  assert.equal(await answer(), null);
  assert.equal(tables.lending_requests[0].status, 'pending');
  const c = chat();
  const asked = await c.tap('lend:approve:r1');
  assert.match(asked.text, /^First, do you know Sam Miller\?/);
  assert.deepEqual(texts(asked)[1], ['know:yes:r1', 'know:no:r1']);
  const how = await c.tap('know:yes:r1');
  assert.match(how.text, /Sam Miller knows it's a yes/);
  assert.equal(how.buttons[0].id, 'hand:pickup:r1');
  assert.equal(tables.lending_requests[0].status, 'approved');
  assert.equal(await howKnown(db, DANA, SAM), 'friend');
  assert.match(await c.tap('know:no:r1'), /already been taken care of/);
  assert.equal(await howKnown(db, DANA, SAM), 'friend');
  assert.doesNotMatch(JSON.stringify(c.recorded), /Sam/);
});

test('no offers a deposit, and meeting comes first without one', async () => {
  const c = chat();
  await c.tap('lend:approve:r1');
  const choose = await c.send("no, I don't know him");
  assert.deepEqual(texts(choose)[1], ['lend:deposit:r1', 'know:anyway:r1', 'lend:reject:r1']);
  assert.equal(tables.lending_requests[0].status, 'pending');
  // Asked once: the next Approve goes straight to the choices.
  assert.equal((await c.tap('lend:approve:r1')).buttons[0].id, 'lend:deposit:r1');
  const how = await c.send('without a deposit');
  assert.equal(how.buttons[0].id, 'hand:meet:r1');
  assert.equal(tables.lending_requests[0].status, 'approved');
  assert.match(await c.tap('hand:pickup:r1'), /You told me you don't know Sam Miller/);
});

test('"Tell Sam yes" is asked about too', async () => {
  const c = chat();
  const first = await c.send('Tell Sam yes');
  const asked = typeof first === 'string' ? await c.send('yes') : first;
  assert.match(asked.text, /do you know Sam Miller/);
  assert.equal(tables.lending_requests[0].status, 'pending');
});

test('friends by request, and shelves without deposits, are approved at once', async () => {
  tables.connections = [link({})];
  assert.match((await chat().tap('lend:approve:r1')).text, /knows it's a yes/);
  tables.connections = [link()];
  tables.lending_requests[0].status = 'pending';
  process.env.DEPOSITS_ENABLED = 'false';
  try { assert.match((await chat().tap('lend:approve:r1')).text, /knows it's a yes/); } finally { process.env.DEPOSITS_ENABLED = 'true'; }
});

test('answers are read only while the question stands', () => {
  const ask = { step: 'ask', id: 'r1', at: 0 };
  assert.deepEqual(readKnow('Yes', ask, 1), { act: 'yes' });
  assert.deepEqual(readKnow("I don't know them", ask, 1), { act: 'no' });
  assert.deepEqual(readKnow('לא מכירה', ask, 1), { act: 'no' });
  assert.equal(readKnow('Do you have Dune?', ask, 1), null);
  assert.equal(readKnow('yes', ask, 25 * 3600000), null);
  assert.equal(readKnow('yes', { ...ask, step: 'choose' }, 1), null);
  assert.equal(knowButton('lend:reject:r1'), null);
});
