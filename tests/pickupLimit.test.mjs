// A book left out for someone who never comes: they are warned, it is cancelled, and both are told.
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
const { handleMessage } = await import('../server/agent/conversation.js');
const { expiredPickup, keptUntil, pickupStep } = await import('../server/shared/pickupLimit.js');
const { missedIt } = await import('../server/agent/feedback.js');

const DAY = 86400000;
const start = Date.UTC(2026, 11, 20, 12); // a Sunday
const at = (day, hours = 0) => new Date(start + day * DAY + hours * 3600000).toISOString();
const ADDRESS = '5 Oak Street, code 1234';
const left = (more = {}, checks = {}) => ({ status: 'approved', handover: { how: 'pickup', text: ADDRESS, at: at(0), ...more }, handover_checks: checks });
const step = (r, day) => pickupStep(r, new Date(at(day, 3)));

test('a warning after two days, the end after three, and an answer starts it again', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((d) => step(left(), d)), [null, null, 'warn', 'warn', 'warn']); // never cancelled unwarned...
  assert.equal(step(left(), 5), 'cancel'); // ...unless the warning can't be sent at all
  assert.equal(step(left({}, { warned: at(2) }), 2), null);
  assert.equal(step(left({}, { warned: at(2) }), 3), 'cancel');
  assert.equal(step(left({}, { warned: at(3) }), 3), null);
  // Still wanted: three more days, without a second warning.
  const still = left({}, { warned: at(2), still: at(2, 1) });
  assert.deepEqual([3, 4, 5].map((d) => step(still, d)), [null, null, 'cancel']);
  assert.equal(keptUntil(still).toISOString().slice(0, 10), '2026-12-25');
  // Left again somewhere else, or a photo of it: news, so a new clock.
  assert.equal(step(left({ at: at(4) }, { warned: at(2) }), 5), null);
  assert.equal(step(left({ photo_at: at(2) }), 3), null);
  // "Come on Thursday" counts from Thursday.
  assert.equal(step(left({ text: 'Any time from Thursday' }), 5), null);
  assert.equal(step(left({ text: 'Any time from Thursday' }), 6), 'warn');
});

test('left alone: a meeting, a courier on its way, a pause, a request that is over', () => {
  for (const r of [left({ how: 'meet' }), left({}, { courier_wanted: at(1) }), left({}, { paused: true }), { ...left(), status: 'lent' }, { status: 'approved', handover: null }]) {
    assert.equal(step(r, 20), null);
    assert.equal(keptUntil(r), null);
  }
});

const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const seed = ({ whatsapp = true, days = 2, checks = {} } = {}) => {
  emails = []; texts = [];
  for (const k of Object.keys(tables)) delete tables[k];
  const handover = { how: 'pickup', by: 'lender', text: ADDRESS, at: ago(days), agreed: false, count: 1 };
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'lender@example.com', full_name: 'Shimon', extra: {} }, { id: 'u2', email: 'ethan@example.com', full_name: 'Ethan Levi', extra: {} }],
    books: [{ id: 'b1', title: 'Six Days', status: 'available', owner_email: 'lender@example.com', owner_name: 'Shimon', extra: {} }],
    lending_requests: [{ id: 'r1', book_id: 'b1', book_title: 'Six Days', owner_email: 'lender@example.com', owner_name: 'Shimon', requester_email: 'ethan@example.com', requester_name: 'Ethan Levi', status: 'approved', created_date: ago(days + 1), updated_date: ago(days), extra: { approved_at: ago(days), handover, handover_checks: checks } }],
    whatsapp_links: whatsapp ? [{ id: 'l1', phone: '+972500000001', user_id: 'u1' }, { id: 'l2', phone: '+972500000002', user_id: 'u2' }] : [],
    whatsapp_contacts: whatsapp ? [['c1', 1, 'lender'], ['c2', 2, 'ethan']].map(([id, n, who]) => ({ id, address: `whatsapp:+97250000000${n}`, sender: 'whatsapp:+12165009420', user_email: `${who}@example.com`, last_inbound_at: new Date().toISOString() })) : [],
  });
};
const run = () => invokeFunction('sendHandoverChecks', {}).then((r) => r.data);
const row = () => tables.lending_requests[0];
const field = (k) => row().extra?.[k] ?? row()[k];
const as = (email) => (name, body) => invokeFunction(name, body, { actorEmail: email }).then((r) => r.data, (e) => e.status);
const [lender, ethan] = ['lender@example.com', 'ethan@example.com'].map(as);
const kinds = () => texts.map((t) => t.ContentSid.replace(/^HX_shelf_|_(?:en|he)_v\d.*$/g, ''));

test('warned once on WhatsApp, then cancelled, and both hear it, without the address', async () => {
  seed();
  assert.equal((await run()).warned, 1);
  assert.deepEqual(kinds(), ['pickup_last_call']);
  assert.equal(texts[0].To, 'whatsapp:+972500000002');
  assert.equal((tables.users[1].extra.agent_state ?? tables.users[1].agent_state).hand.step, 'last_call');
  assert.equal((await run()).warned, 0);
  assert.equal(row().status, 'approved');

  seed({ days: 3, checks: { warned: ago(1) } });
  assert.equal((await run()).cancelled, 1);
  assert.equal(row().status, 'cancelled');
  assert.ok(!field('handover'));
  assert.equal(tables.books[0].status, 'available');
  assert.deepEqual(kinds(), ['pickup_expired', 'pickup_not_collected']);
  assert.deepEqual(texts.map((t) => t.To.at(-1)), ['2', '1']);
  assert.equal(JSON.parse(texts[0].ContentVariables)[3], '3');
  assert.deepEqual(tables.notifications.map((n) => n.recipient_email), ['ethan@example.com', 'lender@example.com']);
  assert.doesNotMatch(JSON.stringify([texts, emails, tables.notifications]), /Oak|1234/);
  await run();
  assert.equal(texts.length, 2);
});

test('people without WhatsApp get it all by email', async () => {
  seed({ whatsapp: false });
  await run();
  assert.deepEqual(emails.map((e) => e.subject), ['Do you still want "Six Days"?']);
  assert.ok(field('handover_checks').warned);
  seed({ whatsapp: false, days: 3, checks: { warned: ago(1) } });
  await run();
  assert.deepEqual(emails.map((e) => [e.to[0], e.subject]), [['ethan@example.com', 'Your request for "Six Days" was cancelled'], ['lender@example.com', 'Ethan Levi didn\'t pick up "Six Days"']]);
  assert.doesNotMatch(JSON.stringify(emails), /Oak|1234/);
});

test('"I still want it" keeps it for them; only the borrower can say so', async () => {
  seed({ days: 3, checks: { warned: ago(1) } });
  await lender('arrangeHandover', { request_id: 'r1', action: 'not_yet' });
  assert.equal(field('handover_checks').still, undefined);
  assert.ok((await ethan('arrangeHandover', { request_id: 'r1', action: 'not_yet' })).until);
  assert.equal((await run()).cancelled, 0);
  assert.equal(row().status, 'approved');
});

test('the lender can have them told now, once, from the second day', async () => {
  seed({ days: 1 });
  assert.equal((await lender('arrangeHandover', { request_id: 'r1', action: 'warn' })).sent, 'early');
  seed();
  assert.equal(await ethan('arrangeHandover', { request_id: 'r1', action: 'warn' }), 404);
  assert.equal((await lender('arrangeHandover', { request_id: 'r1', action: 'warn' })).sent, true);
  assert.equal((await lender('arrangeHandover', { request_id: 'r1', action: 'warn' })).sent, 'already');
  assert.deepEqual(kinds(), ['pickup_last_call']);
});

test('they had the book after all: either of them can still say so, for a while', async () => {
  for (const who of [ethan, lender]) {
    seed({ days: 3, checks: { warned: ago(1) } });
    await run();
    assert.equal((await who('respondLendingRequest', { request_id: 'r1', action: 'handover' })).status, 'lent');
    assert.equal(tables.books[0].status, 'checked_out');
    assert.equal(tables.books[0].borrower_email, 'ethan@example.com');
  }
  assert.equal(expiredPickup({ status: 'cancelled', not_picked_up: ago(31) }), false);
  assert.equal(expiredPickup({ status: 'cancelled' }), false);
  seed(); // one they cancelled themselves is over
  await ethan('cancelBorrowRequest', { request_id: 'r1' });
  assert.equal(await ethan('respondLendingRequest', { request_id: 'r1', action: 'handover' }), 403);
});

const none = { intent: 'other', topic: '', title: '', author: '', person: '', how: '', details: '', place: '' };
const book = (id, who, days, checks = null) => ({ id, role: 'lender', title: `Book ${id}`, who, phone: '', stranger: false, friend: true, plan: { how: 'pickup', text: ADDRESS, at: ago(days) }, checks });
function chat({ open = [book('r1', 'Ethan', 3), book('r2', 'Noa', 3)], hand = null, expired = null } = {}) {
  let state = { lang: 'en', ...(hand && { hand: { at: Date.now(), ...hand } }) };
  let next = none;
  const done = [];
  const asked = [];
  const recorded = [];
  const deps = {
    loadState: async () => structuredClone(state), saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'x', classify: async (...a) => { asked.push(a); return { ...none, ...(typeof next === 'function' ? next(...a) : next) }; }, openHandovers: async () => open,
    findBooks: async () => ({ mine: [], elsewhere: 0 }), myBooks: async () => [], borrowedBooks: async () => [], openExtensions: async () => [], contacts: async () => [],
    openRequests: async () => open.map((h) => ({ id: h.id, book_id: `b${h.id}`, title: h.title, name: h.who, status: 'approved' })),
    sentRequests: async () => [{ id: 'r1', book_id: 'b1', title: 'Book r1', name: 'Dana', status: 'approved' }],
    pickedUp: async (_u, id) => { done.push(['lent', id]); },
    arrange: async (_u, id, action) => { done.push([action, id]); return action === 'warn' ? { sent: true } : { until: '2026-12-24T00:00:00Z' }; },
    remindPickup: async (_u, id) => { done.push(['remind', id]); return { sent: true }; },
    doTask: async (_u, kind, { book: b }) => { done.push([kind, b.request_id]); return {}; },
    expired: async (_u, id) => (expired?.id === id ? expired : null), requestBorrow: async (_u, o) => { done.push(['ask', o.book_id]); },
    record: async (_u, e) => { recorded.push(e); },
  };
  const send = async (text, meaning = none, payload = '') => { next = meaning; const r = (await handleMessage({ user: { id: 'u', email: 'me@example.com' }, text, payload }, deps)).replies[0]; return r?.text ?? r; };
  return { send, done, asked, recorded };
}

const VOICE = "Sounds good, but at a certain point, if he doesn't pick it up, can you just tell him we're gonna cancel the request in like a day if he doesn't respond?";

test('"if he doesn\'t come, cancel" is about the one they just talked about', async () => {
  const c = chat();
  await c.send('Not yet', none, 'hand:notyet:r2');
  assert.equal(await c.send(VOICE, { intent: 'cancel_pickup' }), "Shall I tell Noa that the request for Book r2 will be cancelled tomorrow if I don't hear back?\nReply yes or no.");
  assert.match(await c.send('yes'), /^✓ I told Noa\. If I don't hear back, I'll cancel/);
  assert.deepEqual(c.done, [['not_yet', 'r2'], ['warn', 'r2']]);

  const which = chat();
  assert.match(await which.send(VOICE, { intent: 'cancel_pickup' }), /^Which one\?/);
  assert.match(await which.send('both'), /^Shall I tell Ethan and Noa that/);
  await which.send('yes');
  assert.deepEqual(which.done, [['warn', 'r1'], ['warn', 'r2']]);

  const early = chat({ open: [book('r1', 'Ethan', 0)] });
  assert.match(await early.send(VOICE, { intent: 'cancel_pickup' }), /^I'll take care of that\. If Ethan hasn't picked up Book r1 or answered by \w+day/);
  const told = chat({ open: [book('r1', 'Ethan', 3, { warned: ago(0) })] });
  assert.match(await told.send(VOICE, { intent: 'cancel_pickup' }), /^I've already told Ethan/);

  const now = chat();
  assert.match(await now.send("Cancel Ethan's request", { intent: 'cancel_pickup', person: 'Ethan' }), /^Tell Ethan you can't lend Book r1 right now\?/);
  await now.send('yes');
  assert.deepEqual(now.done, [['decline', 'r1']]);
});

test('"you missed what I said" goes back to what they said, instead of asking again', async () => {
  const meaning = (words, _asked, _talk, _quote, _checkin, _added, wrong) => (words === VOICE ? { intent: wrong ? 'cancel_pickup' : 'remind' } : { intent: 'complaint' });
  const c = chat();
  assert.match(await c.send(VOICE, meaning), /^Which one\?/);
  assert.match(await c.send('Both'), /^Remind Ethan and Noa/);
  assert.match(await c.send('No. You missed what I said.', meaning), /^Sorry, I missed that\.\n\nWhich one\?/);
  assert.equal(c.asked.at(-1)[6], 'remind');
  assert.deepEqual(c.done, []);
  assert.equal(c.recorded.at(-1).kind, 'complaint');
  // Nothing new in it: he asks, as before.
  const same = chat();
  await same.send(VOICE, { intent: 'remind' });
  assert.match(await same.send('You missed what I said', { intent: 'remind' }), /What were you hoping for/);
  // An address is never kept for that.
  const address = chat();
  await address.send("tell Ethan it's at 5 Oak Street", { intent: 'handover', how: 'pickup', person: 'Ethan', details: '5 Oak Street' });
  await address.send('no');
  await address.send('never mind');
  assert.match(await address.send('You missed what I said', { intent: 'complaint' }), /What were you hoping for/);
  for (const said of ["you didn't get what I said", 'That is not what I meant', 'לא הבנת אותי', "You've misunderstood me"]) assert.ok(missedIt(said), said);
  for (const said of ['I missed you', 'wrong', 'who wrote What I Said?']) assert.ok(!missedIt(said), said);
});

test('every likely answer to the warning', async () => {
  const hand = { step: 'last_call', id: 'r1', role: 'borrower', title: 'Book r1', who: 'Dana' };
  const open = [{ ...book('r1', 'Dana', 2), role: 'borrower' }];
  const kept = /^No problem\. Book r1 stays reserved for you until Thursday/;
  for (const said of ['yes', 'no', 'I still want it', "Sorry! I'll come tomorrow", 'not yet', 'please don\'t cancel', 'I have been sick, I will come on Sunday', "I haven't got it yet", 'עדיין רוצה', 'אבוא מחר']) {
    const c = chat({ open, hand });
    const r = await c.send(said);
    assert.deepEqual(c.done, [['not_yet', 'r1']], said);
    if (/^[a-z]/i.test(said)) assert.match(r, kept, said);
  }
  for (const said of ['I have it already', 'I picked it up yesterday', 'already got it', 'הספר כבר אצלי']) {
    const c = chat({ open, hand });
    await c.send(said);
    assert.deepEqual(c.done, [['lent', 'r1']], said);
  }
  for (const said of ['cancel', "I don't need it anymore", 'לבטל']) {
    const c = chat({ open, hand });
    await c.send(said);
    assert.deepEqual(c.done, [], said);
    await c.send('yes');
    assert.deepEqual(c.done, [['cancel_request', 'r1']], said);
  }
});

test('after it ended: ask again, or say they have it, with a tap', async () => {
  const expired = { id: 'r9', book_id: 'b9', role: 'borrower', title: 'Dune', who: 'Dana' };
  const c = chat({ open: [], expired });
  assert.match(await c.send('Request it again', none, 'hand:again:r9'), /^✓ Asked Dana for Dune/);
  assert.match(await c.send('I have it already', none, 'hand:got:r9'), /^✓ Enjoy Dune!/);
  assert.match(await c.send('Request it again', none, 'hand:again:other'), /already been taken care of/);
  assert.deepEqual(c.done, [['ask', 'b9'], ['lent', 'r9']]);
  const owner = chat({ open: [], expired: { ...expired, role: 'lender' } });
  assert.match(await owner.send('They have it', none, 'hand:got:r9'), /marked as lent to Dana/);
});
