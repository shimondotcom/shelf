// "Do you have the book yet?": whom Dewey asks, when, and that he stops.
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 'x';

const tables = {};
let emails = [];
let texts = [];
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
  if (url.host === 'api.twilio.com') { texts.push(Object.fromEntries(new URLSearchParams(String(init.body)))); return json({ sid: 'SM1' }); }
  if (url.host === 'content.twilio.com') return json(init.method === 'POST' ? { sid: `HX_${JSON.parse(init.body).friendly_name}` } : { contents: [] });
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.resend.com') { emails.push(body); return json({ id: 'e' }); }
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
setRegistry((await import('../server/registry.js')).handlers);
const { checkDue, meetingDay } = await import('../server/shared/handoverChecks.js');
const { handleMessage } = await import('../server/agent/conversation.js');

const DAY = 86400000;
const start = Date.UTC(2026, 11, 23, 12); // a Wednesday
const on = (day) => new Date(start + day * DAY);
const request = (more) => ({ approved_at: on(0).toISOString(), ...more });
const plan = (how, text = '', agreed = false) => ({ how, text, agreed, at: on(0).toISOString() });
const firstDay = (r) => { for (let d = 0; d < 60; d++) { const role = checkDue(r, on(d)); if (role) return [d, role]; } return null; };

test('who is asked first, and when', () => {
  assert.deepEqual(firstDay(request({ handover: plan('pickup', 'by the door') })), [1, 'borrower']);
  assert.deepEqual(firstDay(request({ handover: plan('meet', 'Sunday at 6', true) })), [5, 'lender']); // Monday
  assert.deepEqual(firstDay(request({ handover: plan('meet', 'at the café', true) })), [3, 'lender']);
  assert.deepEqual(firstDay(request({ handover: plan('meet', 'Sunday at 6') })), [3, 'lender']); // never agreed
  assert.deepEqual(firstDay(request({})), [3, 'lender']);
});

test('the day they meet, in every language', () => {
  const day = (text) => { const d = meetingDay(text, on(0)); return d === null ? null : d - Math.floor(start / DAY); };
  for (const s of ['Sunday at 6', 'ביום ראשון בשש', 'בראשון ב-18:00', 'الأحد الساعة 6', 'el domingo a las 6', 'dimanche à 18 h', 'Sonntag um 18 Uhr', 'रविवार शाम 6 बजे', 'domingo às 18h', '星期日六点', '周日六点']) assert.equal(day(s), 4, s);
  for (const s of ['tomorrow at 5', 'מחר בחמש', 'demain à 17 h', 'morgen um 5', 'amanhã às 17h', '明天五点']) assert.equal(day(s), 1, s);
  assert.equal(day('segunda às 18h'), 5);
  assert.equal(day('el lunes por la mañana'), 5);
  assert.equal(day('מחרתיים'), 2);
  assert.equal(day('Wednesday evening'), 0);
  assert.equal(day('at the café on the corner'), null);
});

test('the other one is asked once, later, and then nobody', () => {
  const asked = (checks) => request({ handover: plan('pickup'), handover_checks: checks });
  const at = (d) => on(d).toISOString();
  assert.deepEqual(firstDay(asked({ borrower: at(1) })), [4, 'lender']);
  assert.deepEqual(firstDay(asked({ borrower: at(1), not_yet: at(2) })), [9, 'lender']);
  assert.equal(firstDay(asked({ borrower: at(1), lender: at(4) })), null);
  assert.equal(checkDue(request({}), on(50)), null); // too long ago to start asking
});

const seed = ({ whatsapp = true, handover = plan('pickup', '5 Oak Street, code 1234') } = {}) => {
  emails = []; texts = [];
  for (const k of Object.keys(tables)) delete tables[k];
  const ago = new Date(Date.now() - DAY).toISOString();
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'lender@example.com', full_name: 'Shimon', extra: {} }, { id: 'u2', email: 'ethan@example.com', full_name: 'Ethan Levi', extra: {} }],
    books: [{ id: 'b1', title: 'Six Days', status: 'available', owner_email: 'lender@example.com', extra: {} }],
    lending_requests: [{ id: 'r1', book_id: 'b1', book_title: 'Six Days', owner_email: 'lender@example.com', owner_name: 'Shimon', requester_email: 'ethan@example.com', requester_name: 'Ethan Levi', status: 'approved', created_date: ago, updated_date: ago, extra: { approved_at: ago, handover: { ...handover, at: ago } } }],
    whatsapp_links: whatsapp ? [{ id: 'l2', phone: '+972500000002', user_id: 'u2' }] : [],
    whatsapp_contacts: whatsapp ? [{ id: 'c2', address: 'whatsapp:+972500000002', sender: 'whatsapp:+12165009420', user_email: 'ethan@example.com', last_inbound_at: new Date().toISOString() }] : [],
  });
};
const run = () => invokeFunction('sendHandoverChecks', {}).then((r) => r.data);

test('asked on WhatsApp, not by email too, and only once', async () => {
  seed();
  assert.equal((await run()).asked, 1);
  assert.equal(texts.length, 1);
  assert.match(texts[0].ContentSid, /got_book_check/);
  assert.equal(emails.length, 0);
  assert.doesNotMatch(JSON.stringify(texts), /Oak|1234/);
  assert.equal(tables.users[1].extra.agent_state?.hand.step ?? tables.users[1].agent_state?.hand.step, 'check');
  await run();
  assert.equal(texts.length, 1);
});

test('without WhatsApp it is an email, with no address in it', async () => {
  seed({ whatsapp: false });
  await run();
  assert.deepEqual(emails.map((e) => e.to), ['ethan@example.com']);
  assert.match(emails[0].subject, /Do you have "Six Days" yet\?/);
  assert.doesNotMatch(JSON.stringify(emails), /Oak|1234/);
});

test('nobody is asked about a book that is already lent', async () => {
  seed();
  tables.books[0].status = 'checked_out';
  assert.equal((await run()).asked, 0);
  seed();
  tables.lending_history = [{ id: 'h', book_id: 'b1', borrower_email: 'ethan@example.com', created_date: new Date().toISOString(), status: 'returned' }];
  assert.equal((await run()).asked, 0);
  assert.equal(texts.length + emails.length, 0);
});

const none = { intent: 'other', topic: '', title: '', author: '', person: '', how: '', details: '' };
function chat(role, hand = true) {
  const h = { id: 'r1', role, title: 'Six Days', who: 'Dana', phone: '', stranger: false, plan: null };
  let state = hand ? { hand: { step: 'check', id: 'r1', role, title: 'Six Days', who: 'Dana', at: Date.now() - 3 * 3600000 } } : {};
  const done = [];
  const deps = {
    loadState: async () => structuredClone(state), saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'x', classify: async () => ({ ...none, ...next }), openHandovers: async () => [h],
    findBooks: async () => ({ mine: [], elsewhere: 0 }), myBooks: async () => [], borrowedBooks: async () => [], openRequests: async () => [], openExtensions: async () => [], contacts: async () => [],
    pickedUp: async () => { done.push('lent'); }, arrange: async (_u, _id, action) => { done.push(action); }, doTask: async () => ({}),
  };
  let next = none;
  const send = async (text, payload = '', meaning = none) => { next = meaning; return (await handleMessage({ user: { id: 'u', email: 'me@example.com' }, text, payload }, deps)).replies[0]; };
  return { send, done };
}

test('a plain yes, "not yet" and the buttons are answers', async () => {
  for (const [role, said, done, reply] of [
    ['borrower', 'yes', 'lent', /^✓ Enjoy Six Days! I told Dana/], ['lender', 'yes, yesterday', 'lent', /^✓ "Six Days" is marked as lent to Dana/], ['lender', 'כן', 'lent', /./],
    ['borrower', 'not yet', 'not_yet', /^No problem\. Tell me when you have Six Days/], ['lender', 'no', 'not_yet', /^No problem\. Tell me once Dana has Six Days/], ['borrower', 'עוד לא', 'not_yet', /./], ['borrower', 'pas encore', 'not_yet', /./],
  ]) {
    const c = chat(role);
    assert.match(await c.send(said), reply, said);
    assert.deepEqual(c.done, [done], said);
  }
  const tap = chat('borrower', false);
  assert.match(await tap.send('Not yet', 'hand:notyet:r1'), /^No problem/);
  const other = chat('borrower');
  await other.send('who has Dune?');
  assert.deepEqual(other.done, []);
});

test('"Yes, I did" and "No, I didn\'t", the ways people really write it', async () => {
  const seen = {};
  for (const [said, done] of [
    ['Yes, I did', 'lent'], ['yes i did!', 'lent'], ['Yes I did, thank you', 'lent'], ['I did', 'lent'], ['Yes, I picked it up', 'lent'], ['כן, אספתי', 'lent'],
    ["No, I didn't", 'not_yet'], ['No, I didn\u2019t', 'not_yet'], ['no i didnt', 'not_yet'], ["I didn't", 'not_yet'], ["No, I didn't pick it up yet", 'not_yet'], ["I haven't yet", 'not_yet'], ["Haven't picked it up", 'not_yet'], ['Nope, tomorrow', 'not_yet'], ['לא, עוד לא', 'not_yet'], ['לא אספתי', 'not_yet'],
  ]) {
    const c = chat('borrower');
    const reply = await c.send(said);
    seen[said] = c.done.join();
    if (done === 'not_yet' && c.done[0] === 'not_yet' && /^[A-Z]/i.test(said)) assert.match(reply, /^No problem\. Tell me when you have Six Days/, said);
    assert.ok(c.done.length < 2, said);
  }
  assert.deepEqual(Object.entries(seen).filter(([k, v]) => v !== (/^(yes|i did$|כן)/i.test(k) ? 'lent' : 'not_yet')), []);
});

test('"I picked it up" in their own words, without being asked', async () => {
  const c = chat('borrower', false);
  assert.match(await c.send('I got the book from Dana', '', { intent: 'picked_up', person: 'Dana' }), /^Shall I tell Dana that you have Six Days now\?/);
  assert.deepEqual(c.done, []);
  assert.match(await c.send('yes'), /^✓ Enjoy Six Days!/);
  assert.deepEqual(c.done, ['lent']);
});
