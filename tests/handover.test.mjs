// How an approved book changes hands: what Dewey asks and passes on, who may see it, and that
// an address or a door code doesn't stay anywhere.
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
const files = new Set(); // in the private bucket
const PNG = (await (await import('sharp')).default({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()).toString('base64');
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
  if (url.pathname.startsWith('/storage/v1/object')) {
    const path = decodeURIComponent(url.pathname).replace(/^\/storage\/v1\/object\/(?:sign\/)?handover\/?/, '');
    if (url.pathname.includes('/sign/')) return json({ signedURL: `/object/sign/handover/${path}?token=t` });
    if (init.method === 'DELETE') { JSON.parse(init.body).prefixes.forEach((p) => files.delete(p)); return json([]); }
    files.add(path);
    return json({ Key: path });
  }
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
const { learnRow, scrub } = await import('../server/agent/learn.js');
const { withNotice } = await import('../server/agent/alerts.js');
const { forgetOldPlans, planText } = await import('../server/shared/handover.js');

const ADDRESS = '5 Oak Street, by the door. The code is 1234#';
const none = { intent: 'other', topic: '', title: '', author: '', person: '', how: '', details: '' };
const REQUEST = { id: 'r1', role: 'lender', title: 'Six Days: A History', who: 'Ethan Levi', phone: '+972500000000', stranger: false, plan: null };

function chat({ open = [REQUEST], pending = [], fails = 0 } = {}) {
  let state = {};
  let next = none;
  const done = [];
  const recorded = [];
  const read = [];
  const removed = [];
  const deps = {
    loadState: async () => structuredClone(state),
    saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'https://shelf.is/s',
    classify: async (words) => { read.push(words); return { ...none, ...next }; },
    findBooks: async () => ({ mine: [], elsewhere: 0 }),
    myBooks: async () => [], borrowedBooks: async () => [], openRequests: async () => pending, openExtensions: async () => [], contacts: async () => [],
    doTask: async (_u, kind, { book }) => { if (kind === 'remove') { removed.push(book.id); return {}; } done.push([kind, book.request_id]); return {}; },
    setArea: async () => { done.push(['area']); return { area: 'x' }; },
    openHandovers: async () => open,
    arrange: async (_u, ...a) => { if (fails) throw Object.assign(new Error('x'), { status: fails }); done.push(a); },
    forgetPlace: async () => { done.push(['forget']); },
    pickedUp: async (_u, id) => { done.push(['got', id]); },
    record: async (user, event) => { recorded.push(learnRow(user, event)); },
  };
  const send = async (text, extra = {}, meaning = none) => { next = meaning; return (await handleMessage({ user: { id: 'u', email: 'me@example.com' }, text, ...extra }, deps)).replies[0]; };
  const tap = (payload) => send('tapped', { payload });
  return { send, tap, done, recorded, read, deps, removed, state: () => state };
}

test('leaving it for pickup: asked, shown, sent after a yes, and never kept', async () => {
  const c = chat();
  assert.match(await c.tap('hand:pickup:r1'), /^Where can Ethan Levi pick up Six Days\?/);
  const shown = await c.send(ADDRESS);
  assert.ok(shown.includes(`\n\n${ADDRESS}\n\n`), shown);
  assert.match(shown, /^Shall I send this to Ethan Levi, about Six Days\?/);
  assert.deepEqual(c.done, []);
  assert.match(await c.send('yes'), /^✓ I told Ethan Levi where to pick up Six Days\./);
  assert.deepEqual(c.done, [['r1', 'pickup', ADDRESS, true]]);
  assert.doesNotMatch(JSON.stringify([c.recorded, c.state(), c.read]), /Oak|1234/);
  assert.equal(c.recorded.length, 3);
});

test('a forgotten door code is added, and no lets them write it again', async () => {
  const c = chat();
  await c.tap('hand:pickup:r1');
  await c.send('5 Oak Street');
  assert.match(await c.send('and the code is 1234'), /5 Oak Street, and the code is 1234/);
  assert.match(await c.send('no'), /haven't sent it/);
  assert.match(await c.send('12 Elm Road'), /\n\n12 Elm Road\n\n/);
  await c.send('ok');
  assert.deepEqual(c.done, [['r1', 'pickup', '12 Elm Road', true]]);
  await c.tap('hand:pickup:r1');
  await c.send('never mind');
  await c.send('yes');
  assert.equal(c.done.length, 1);
});

test('a friend knows where they live: a yes is enough, and anything they write is added', async () => {
  const c = chat({ open: [{ ...REQUEST, friend: true }] });
  const asked = await c.tap('hand:pickup:r1');
  assert.match(asked, /^Does Ethan Levi know where you live\?/);
  assert.deepEqual(c.done, []);
  assert.match(await c.send('yes'), /^✓ I told Ethan Levi/);
  assert.deepEqual(c.done, [['r1', 'pickup', 'At my place.', false]]);

  const more = chat({ open: [{ ...REQUEST, friend: true }] });
  await more.tap('hand:pickup:r1');
  assert.match(await more.send('The code is 1234#'), /At my place\. The code is 1234#/);
  assert.deepEqual(more.done, []);
  await more.send('yes');
  assert.deepEqual(more.done, [['r1', 'pickup', 'At my place. The code is 1234#', false]]);

  // A friend on Shelf isn't always one in real life.
  for (const [said, sent] of [['yes, she does', true], ['Yes, they know', true], ['כן', true], ['no', false], ["No, he doesn't", false], ["she doesn't know where I live", false], ['לא', false]]) {
    const d = chat({ open: [{ ...REQUEST, friend: true }] });
    await d.tap('hand:pickup:r1');
    const reply = await d.send(said);
    assert.equal(d.done.length, sent ? 1 : 0, said);
    if (sent) continue;
    if (/[a-z]/i.test(said)) assert.match(reply, /^Where can Ethan Levi pick up Six Days\? Tell me all they need: the address/, said);
    await d.send(ADDRESS);
    await d.send('yes');
    assert.deepEqual(d.done, [['r1', 'pickup', ADDRESS, true]], said);
  }
  const typed = chat({ open: [{ ...REQUEST, friend: true }] });
  await typed.tap('hand:pickup:r1');
  assert.match(await typed.send(`No, ${ADDRESS}`), /At my place\. 5 Oak Street/);
  assert.deepEqual(typed.done, []);

  const saved = chat({ open: [{ ...REQUEST, friend: true, place: ADDRESS }] });
  assert.match(await saved.tap('hand:pickup:r1'), /5 Oak Street/); // one they gave before is still offered
});

test('the place they used last time is offered, and still needs a yes', async () => {
  const c = chat({ open: [{ ...REQUEST, stranger: true, place: ADDRESS }] });
  const shown = await c.tap('hand:pickup:r1');
  assert.ok(shown.includes(ADDRESS));
  assert.match(shown, /only in a group together[^]*the place you used last time/);
  assert.deepEqual(c.done, []);
  await c.send('it is with the neighbour today');
  await c.send('yes');
  assert.deepEqual(c.done.pop(), ['r1', 'pickup', `${ADDRESS}, it is with the neighbour today`, false]); // only this once
  await c.tap('hand:pickup:r1');
  await c.send('no');
  assert.match(await c.send('12 Elm Road'), /remember it for next time/);
  await c.send('yes');
  assert.deepEqual(c.done.pop(), ['r1', 'pickup', '12 Elm Road', true]);
  assert.match(await c.send("tell Ethan it's by my door", {}, { intent: 'handover', how: 'pickup', details: "It's by my door" }), /delete my copy/);
  await c.send('yes');
  assert.equal(c.done.pop()[3], false); // doesn't replace a full address
  assert.match(await c.send('forget my address', {}, { intent: 'forget_address' }), /forgotten your pickup address/);
  assert.deepEqual(c.done, [['forget']]);
  assert.doesNotMatch(JSON.stringify([c.recorded, c.state()]), /Oak|Elm|\b1234\b/);
});

test('something else entirely drops the question, so a later yes sends nothing', async () => {
  const c = chat();
  await c.tap('hand:pickup:r1');
  await c.send(ADDRESS);
  await c.send('who has Dune?');
  await c.send('yes');
  assert.deepEqual(c.done, []);
  assert.doesNotMatch(JSON.stringify(c.state()), /Oak/);
});

test('a location shared as the answer is passed on, not saved as their area', async () => {
  const c = chat();
  await c.tap('hand:pickup:r1');
  assert.match(await c.send('', { location: { lat: 31.7, lng: 35.2 } }), /maps\.google\.com\/\?q=31\.7,35\.2/);
  await c.send('yes');
  assert.deepEqual(c.done, [['r1', 'pickup', 'https://maps.google.com/?q=31.7,35.2', true]]);
});

test('in their own words, and only to the person they named', async () => {
  const c = chat({ open: [REQUEST, { ...REQUEST, id: 'r2', who: 'Noa', title: 'Dune' }] });
  assert.match(await c.send('tell Ethan it is by my door', {}, { intent: 'handover', how: 'pickup', person: 'Ethan', details: "It's by my door" }), /to Ethan Levi, about Six Days/);
  await c.send('no');
  await c.send('no');
  assert.match(await c.send('tell Sam to come over', {}, { intent: 'handover', how: 'pickup', person: 'Sam', details: ADDRESS }), /don't see a book/);
  assert.match(await c.send('help coordinate', {}, { intent: 'handover' }), /^Which one\?\n1\. Six Days \(Ethan Levi\)\n2\. Dune \(Noa\)/);
  const how = await c.send('2');
  assert.deepEqual(how.buttons.map((b) => b.id), ['hand:pickup:r2', 'hand:meet:r2', 'lend:handover:r2']);
  assert.doesNotMatch(JSON.stringify(c.recorded), /Oak/);
});

test('"can you arrange?" is about the book they just said yes to, and they can pick another', async () => {
  const at = (hours) => new Date(Date.now() - hours * 3600000).toISOString();
  const old = { ...REQUEST, id: 'r2', role: 'borrower', who: 'Noa Bar', title: 'Dune', at: at(24 * 40) };
  const c = chat({ open: [old, { ...REQUEST, at: at(2) }] });
  const ask = () => c.send('can you arrange?', {}, { intent: 'handover' });
  const first = await ask();
  assert.match(first.text, /^How should Ethan Levi get "Six Days"\?[^]*another book, tell me which/);
  assert.equal(first.buttons[0].id, 'hand:pickup:r1');
  assert.match(await c.send('the other one'), /^Which one\?\n1\. Six Days \(Ethan Levi\)\n2\. Dune \(Noa Bar\)/);
  assert.match(await c.send('Dune'), /^Noa Bar hasn't told me yet/);
  await ask();
  assert.match(await c.send('Dune'), /^Noa Bar hasn't told me yet/);
  await ask();
  assert.match(await c.tap('hand:pickup:r1'), /^Where can Ethan Levi pick up Six Days/);
  const both = chat({ open: [{ ...old, at: at(1) }, { ...REQUEST, at: at(2) }] });
  assert.match(await both.send('can you arrange?', {}, { intent: 'handover' }), /^Which one\?/);
});

test('a request whose book was already lent and returned is not offered', async () => {
  seed();
  const { taskDeps } = await import('../server/agent/taskDeps.js');
  const { createClientFromRequest } = await import('../server/client.js');
  const deps = taskDeps(createClientFromRequest(new Request('https://shelf.is')).asServiceRole.entities);
  const open = async () => (await deps.openHandovers({ id: 'u2', email: 'ethan@example.com' })).length;
  assert.equal(await open(), 1);
  tables.lending_history = [{ id: 'h0', book_id: 'b1', borrower_email: 'ethan@example.com', created_date: '2020-01-01T00:00:00Z', status: 'returned' }];
  assert.equal(await open(), 1); // an earlier loan of the same book
  tables.lending_history.push({ id: 'h1', book_id: 'b1', borrower_email: 'Ethan@example.com', created_date: new Date(Date.now() + 1000).toISOString(), status: 'returned_late' });
  assert.equal(await open(), 0);
});

test('a request still waiting for a yes is answered first', async () => {
  const c = chat({ open: [], pending: [{ id: 'r9', book_id: 'b9', title: 'Dune', name: 'Ethan', status: 'pending', due: '' }] });
  assert.match(await c.send('he can pick it up', {}, { intent: 'handover', how: 'pickup' }), /^Tell Ethan yes/);
  assert.equal((await c.send('yes')).template.kind, 'handover');
  assert.deepEqual(c.done, [['approve', 'r9']]);
});

test('someone known only from a group: a word before giving an address', async () => {
  const c = chat({ open: [{ ...REQUEST, stranger: true }] });
  assert.match(await c.tap('hand:pickup:r1'), /only in a group together/);
  assert.doesNotMatch(await c.tap('hand:meet:r1'), /only in a group/);
});

test('the borrower sees where it is, says they have it, or suggests a time', async () => {
  const mine = { ...REQUEST, role: 'borrower', who: 'Shimon', phone: '' };
  const c = chat({ open: [{ ...mine, plan: { how: 'pickup', by: 'lender', text: ADDRESS } }] });
  const where = await c.tap('hand:where:r1');
  assert.ok(where.text.includes(ADDRESS));
  assert.equal(where.buttons[0].id, 'hand:got:r1');
  assert.match(await c.tap('hand:got:r1'), /^✓ Enjoy Six Days!/);
  assert.match(await c.tap('hand:pickup:r1'), /already been taken care of/); // only the lender's button
  assert.doesNotMatch(JSON.stringify(c.recorded), /Oak|1234/);

  const m = chat({ open: [{ ...mine, plan: { how: 'meet', by: 'lender', text: 'Sunday at 6' } }] });
  assert.match(await m.tap('hand:ok:r1'), /that works: Sunday at 6$/);
  assert.match(await m.tap('hand:other:r1'), /^What time and place suit you\?/);
  await m.send('Monday at 7');
  await m.send('yes');
  assert.deepEqual(m.done, [['r1', 'agree'], ['r1', 'meet', 'Monday at 7', false]]);
});

test('door codes are taken out of anything that is recorded, page numbers are not', () => {
  for (const s of ['the door code is 4821#', 'הקוד בכניסה 4821', 'el código es 4821', 'رمز الباب 4821', '密码是4821', 'Code: #4821']) assert.doesNotMatch(scrub(s), /4821/, s);
  assert.equal(scrub("I'm on page 482 of Dune"), "I'm on page 482 of Dune");
  assert.equal(scrub('who has The Da Vinci Code?'), 'who has The Da Vinci Code?');
});

test('a notice never gets lost behind buttons', () => {
  const r = { text: 'x', template: { kind: 'handover', values: [] } };
  assert.deepEqual(withNotice([r], 'Notice'), [r, 'Notice']);
  assert.equal(planText('5 Oak St\n\n  floor 2.\ncode 12 '), '5 Oak St, floor 2. code 12');
});

const seed = () => {
  emails = []; texts = [];
  for (const k of Object.keys(tables)) delete tables[k];
  const user = (id, email, full_name) => ({ id, email, full_name, extra: {} });
  Object.assign(tables, {
    users: [user('u1', 'lender@example.com', 'Shimon'), user('u2', 'ethan@example.com', 'Ethan Levi'), user('u3', 'other@example.com', 'Eve')],
    books: [{ id: 'b1', title: 'Six Days', status: 'available', owner_email: 'lender@example.com', owner_name: 'Shimon', extra: {} }],
    lending_requests: [{ id: 'r1', book_id: 'b1', book_title: 'Six Days', owner_email: 'lender@example.com', owner_name: 'Shimon', requester_email: 'ethan@example.com', requester_name: 'Ethan Levi', status: 'approved', created_date: new Date().toISOString(), extra: {} }],
    whatsapp_links: [{ id: 'l2', phone: '+972500000002', user_id: 'u2' }],
    whatsapp_contacts: [{ id: 'c2', address: 'whatsapp:+972500000002', sender: 'whatsapp:+12165009420', user_email: 'ethan@example.com', last_inbound_at: new Date().toISOString() }],
  });
};
const as = (email) => (name, body) => invokeFunction(name, body, { actorEmail: email }).then((r) => r.data, (e) => e.status);
const [lender, ethan, eve] = ['lender@example.com', 'ethan@example.com', 'other@example.com'].map(as);
const plan = () => tables.lending_requests[0].extra.handover;

test('only the two people in the loan can arrange it, each on their own side', async () => {
  seed();
  assert.equal(await eve('arrangeHandover', { request_id: 'r1', action: 'meet', text: 'x' }), 404);
  assert.equal(await ethan('arrangeHandover', { request_id: 'r1', action: 'pickup', text: 'x' }), 404);
  assert.equal(await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ' \n ' }), 400);
  assert.equal(plan(), undefined);
});

test('the address reaches the borrower on WhatsApp only, and is deleted at pickup', async () => {
  seed();
  assert.equal((await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS })).handover.text, ADDRESS);
  assert.equal(texts.length, 1);
  assert.equal(texts[0].To, 'whatsapp:+972500000002');
  assert.equal(JSON.parse(texts[0].ContentVariables)[3], ADDRESS);
  assert.equal(emails.length, 1);
  assert.doesNotMatch(JSON.stringify([emails, tables.notifications, tables.whatsapp_alerts]), /Oak|1234/);

  assert.equal(await eve('respondLendingRequest', { request_id: 'r1', action: 'handover' }), 403);
  assert.equal(await ethan('respondLendingRequest', { request_id: 'r1', action: 'reject' }), 403);
  const got = await ethan('respondLendingRequest', { request_id: 'r1', action: 'handover' });
  assert.equal(got.status, 'lent');
  assert.equal(got.book, undefined);
  assert.equal(tables.books[0].status, 'checked_out');
  assert.equal(tables.books[0].borrower_email, 'ethan@example.com');
  assert.equal(plan(), null);
  assert.doesNotMatch(JSON.stringify(tables), /Oak/);
  assert.equal(await ethan('respondLendingRequest', { request_id: 'r1', action: 'handover' }), 403);
});

test('the pickup place is remembered for its owner only, when they want it, until they delete it', async () => {
  seed();
  const place = (i) => tables.users[i].extra.pickup_place;
  await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
  assert.equal(place(0), undefined);
  assert.equal((await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS, remember: true })).pickup_place.text, ADDRESS);
  const { taskDeps } = await import('../server/agent/taskDeps.js');
  const { createClientFromRequest } = await import('../server/client.js');
  const deps = taskDeps(createClientFromRequest(new Request('https://shelf.is')).asServiceRole.entities);
  assert.equal((await deps.openHandovers(tables.users[0]))[0].place, ADDRESS);
  await ethan('arrangeHandover', { request_id: 'r1', action: 'meet', text: 'Sunday', remember: true });
  assert.equal(place(1), undefined);
  await ethan('arrangeHandover', { action: 'forget' });
  assert.equal(place(0).text, ADDRESS);
  await lender('arrangeHandover', { action: 'forget' });
  assert.equal(place(0), null);
});

test('a day after their last message, WhatsApp gets a button instead of the address', async () => {
  seed();
  tables.whatsapp_contacts[0].last_inbound_at = '2026-01-01T00:00:00Z';
  await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
  assert.doesNotMatch(JSON.stringify([texts, emails]), /Oak|1234/);
});

test('meeting: one suggests, the other agrees, and cancelling deletes it', async () => {
  seed();
  await ethan('arrangeHandover', { request_id: 'r1', action: 'meet', text: 'Sunday at 6' });
  assert.equal(await ethan('arrangeHandover', { request_id: 'r1', action: 'agree' }), 409); // not to his own
  assert.equal((await lender('arrangeHandover', { request_id: 'r1', action: 'agree' })).handover.agreed, true);
  assert.match(texts.at(-1).Body, /Shimon said yes to your plan for Six Days: Sunday at 6$/);
  assert.ok((await ethan('arrangeHandover', { request_id: 'r1', action: 'not_yet' })).handover);
  assert.ok(tables.lending_requests[0].extra.handover_checks.not_yet);
  await lender('respondLendingRequest', { request_id: 'r1', action: 'reject' });
  assert.equal(plan(), null);
});

test('the borrower cancels their own request, and the lender hears it', async () => {
  for (const status of ['pending', 'approved']) {
    seed();
    tables.lending_requests[0].status = status;
    tables.whatsapp_links.push({ id: 'l1', phone: '+972500000001', user_id: 'u1' });
    tables.whatsapp_contacts.push({ id: 'c1', address: 'whatsapp:+972500000001', sender: 'whatsapp:+12165009420', user_email: 'lender@example.com', last_inbound_at: new Date().toISOString() });
    if (status === 'approved') await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
    emails = []; texts = []; tables.notifications = [];
    assert.deepEqual((await ethan('getMyRequests')).requests.map((r) => r.status), [status]);
    for (const other of [eve, lender]) assert.equal(await other('cancelBorrowRequest', { request_id: 'r1' }), 404);
    assert.equal(texts.length + emails.length + tables.notifications.length, 0);
    assert.deepEqual(await ethan('cancelBorrowRequest', { request_id: 'r1' }), { status: 'cancelled' });
    assert.equal(tables.lending_requests[0].status, 'cancelled');
    assert.deepEqual((await ethan('getMyRequests')).requests, []);
    assert.equal(plan(), null);
    assert.equal(tables.books[0].status, 'available');
    assert.deepEqual(tables.notifications.map((n) => n.recipient_email), ['lender@example.com']);
    assert.deepEqual(emails.map((e) => e.to), [['lender@example.com']]);
    assert.equal(texts.length, 1);
    assert.equal(texts[0].To, 'whatsapp:+972500000001');
    assert.match(texts[0].Body, /^Ethan Levi no longer needs your book "Six Days"/);
    for (const said of [texts[0].Body, tables.notifications[0].message, emails[0].html]) assert.equal(/take it back/.test(said), status === 'approved');
    assert.doesNotMatch(JSON.stringify([texts, emails, tables.notifications.map((n) => n.message)]), /Oak|1234|ethan@example/);
    // Once is enough, and the lender can't answer it any more.
    assert.equal(await ethan('cancelBorrowRequest', { request_id: 'r1' }), 409);
    assert.equal(await lender('respondLendingRequest', { request_id: 'r1', action: 'approve' }), 409);
    assert.equal(texts.length, 1);
  }
});

test('no cancelling once they have the book, and a limit on asking again and again', async () => {
  seed();
  tables.lending_history = [{ id: 'h1', book_id: 'b1', borrower_email: 'ethan@example.com', created_date: new Date(Date.now() + 1000).toISOString() }];
  assert.equal(await ethan('cancelBorrowRequest', { request_id: 'r1' }), 409);
  seed();
  tables.lending_requests = [];
  for (let i = 0; i < 3; i++) {
    const { request } = await ethan('requestBook', { book_id: 'b1' });
    assert.deepEqual(await ethan('cancelBorrowRequest', { request_id: request.id }), { status: 'cancelled' });
  }
  assert.equal(await ethan('requestBook', { book_id: 'b1' }), 429);
});

test('nothing arranged: the borrower can still say they have it, but that makes nobody friends', async () => {
  for (const arranged of [false, true]) {
    seed();
    if (arranged) await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
    assert.equal((await ethan('respondLendingRequest', { request_id: 'r1', action: 'handover' })).status, 'lent');
    assert.equal((tables.connections || []).length, arranged ? 1 : 0);
  }
});

test('it can go back and forth only so often', async () => {
  seed();
  for (let i = 0; i < 12; i++) await ethan('arrangeHandover', { request_id: 'r1', action: 'meet', text: `day ${i}` });
  assert.equal(await ethan('arrangeHandover', { request_id: 'r1', action: 'meet', text: 'again' }), 429);
});

test('plans and drafts nobody finished are deleted', async () => {
  const now = Date.now();
  const old = (days) => now - days * 86400000;
  const updated = [];
  const entity = (rows) => ({ filter: async () => rows, list: async () => rows, update: async (id, data) => { updated.push([id, data]); } });
  await forgetOldPlans({
    LendingRequest: entity([{ id: 'a', handover: { at: old(31) } }, { id: 'b', handover: { at: old(29) } }, { id: 'c' }]),
    User: entity([{ id: 'u', agent_state: { lang: 'he', hand: { at: old(2), text: ADDRESS } } }, { id: 'v', agent_state: { hand: { at: old(0) } } }]),
  }, now);
  assert.deepEqual(updated, [['a', { handover: null }], ['u', { agent_state: { lang: 'he', hand: null } }]]);
});

// Two people waiting for a book, and a photo of where both of them are (December 2026).
const RON = { ...REQUEST, id: 'r2', title: 'Live Like a Founder', who: 'Ron' };
const PLAN = { how: 'pickup', by: 'lender', text: ADDRESS };
const IMAGE = [{ data: 'x', mediaType: 'image/jpeg' }];
function spot({ open = [{ ...REQUEST, plan: PLAN }, { ...RON, plan: PLAN }], place = true, books = [{ title: 'Live Like a Founder', author: '', isbn: '', confidence: 'high', box: null }] } = {}) {
  const c = chat({ open });
  const added = [];
  let shelf = [{ id: 'b2', title: 'Live Like a Founder', author: '', isbn: '' }];
  let files = 0;
  Object.assign(c.deps, {
    identify: async () => ({ books, unreadable_count: 1, place, image: IMAGE[0] }),
    existingBooks: async () => shelf,
    lookup: async (q) => q.map(() => ({ found: false })),
    addBooks: async (_u, list) => { const made = list.map((b) => ({ ...b, id: `new${added.length}` })); added.push(...made); shelf = [...shelf, ...made]; return { added: made, failed: [] }; },
    keepPhoto: async () => `drafts/u/${++files}.jpg`,
    openPhoto: async () => IMAGE[0],
    dropPhoto: async (_u, path) => { c.done.push(['drop', path]); },
    photoLink: async (path) => `https://files.example/${path}`,
    remindPickup: async (_u, id) => { c.done.push(['remind', id]); return { sent: id === 'r1' ? true : 'already' }; },
  });
  return { ...c, added, photo: (text = '') => c.send(text, { images: IMAGE }) };
}

test('a photo of where the books are is offered to the people waiting, not added to the shelf', async () => {
  for (const said of ['yes', "It's here", 'Both', 'For them to pick up', 'Both are ready to pickup this is the location for the person']) {
    const c = spot();
    const asked = await c.photo();
    assert.match(asked, /^Shall I send your photo to Ethan Levi and Ron, to show where to find Six Days and Live Like a Founder\?/);
    assert.match(asked, /just one name/);
    assert.deepEqual(c.done, []);
    assert.match(await c.send(said), /^✓ I sent your photo to Ethan Levi and Ron/, said);
    assert.deepEqual(c.done, [['r1', 'photo', '', false, 'drafts/u/1.jpg'], ['r2', 'photo', '', false, 'drafts/u/1.jpg'], ['drop', 'drafts/u/1.jpg']]);
    assert.deepEqual(c.added, []);
    assert.doesNotMatch(JSON.stringify(c.recorded), /drafts|Oak/);
  }
  const c = spot();
  await c.photo();
  assert.match(await c.send("No, I'm telling you where it is"), /^Shall I send your photo/);
  assert.deepEqual(c.done, []);

  const one = spot();
  await one.photo();
  assert.match(await one.send('just Ron'), /^Shall I send your photo to Ron, .* Live Like a Founder/);
  assert.match(await one.send('behind the shoes'), /\n\nbehind the shoes\n\n/);
  await one.send('yes');
  assert.deepEqual(one.done[0], ['r2', 'photo', 'behind the shoes', false, 'drafts/u/1.jpg']);
});

test('a photo that was of books after all goes on the shelf, after a no', async () => {
  const c = spot({ books: [{ title: 'Emma', author: 'Jane Austen', isbn: '', confidence: 'high', box: null }] });
  await c.photo();
  assert.match(await c.send('no'), /haven't sent it\. Are these books/);
  await c.send('yes');
  assert.deepEqual(c.added.map((b) => b.title), ['Emma']);
  assert.deepEqual(c.done, [['drop', 'drafts/u/1.jpg']]);

  // Nothing about the spot in it, or nobody waiting: books for the shelf, as always.
  for (const more of [{ place: false }, { open: [] }, { open: [{ ...REQUEST, role: 'borrower' }] }]) {
    const d = spot({ books: [{ title: 'Emma', author: 'Jane Austen', isbn: '', confidence: 'high', box: null }], ...more });
    await d.photo();
    assert.deepEqual(d.added.map((b) => b.title), ['Emma'], JSON.stringify(more));
  }
});

test('a photo sent when he asks where the book is goes with the address', async () => {
  const c = spot({ open: [REQUEST] });
  await c.tap('hand:pickup:r1');
  assert.match(await c.photo(), /^Got your photo\. I'll send it along\.\n\nWhere can Ethan Levi pick up Six Days/);
  assert.match(await c.send(ADDRESS), /With your photo/);
  await c.send('yes');
  assert.deepEqual(c.done[0], ['r1', 'pickup', ADDRESS, true, 'drafts/u/1.jpg']);

  const friend = spot({ open: [{ ...REQUEST, friend: true }] });
  await friend.tap('hand:pickup:r1');
  assert.match(await friend.photo(), /^Got your photo[^]*know where you live\?/);
  await friend.send('yes');
  assert.deepEqual(friend.done[0], ['r1', 'pickup', 'At my place.', false, 'drafts/u/1.jpg']);
});

test('"both" to "which one?" is both of them', async () => {
  for (const said of ['Both', 'both of them', 'שניהם', 'todos', 'beide']) {
    const c = spot({ open: [REQUEST, RON] });
    assert.match(await c.send('for them to pick up', {}, { intent: 'handover', how: 'pickup' }), /^Which one\?[^]*"both"/);
    assert.ok(/Ethan Levi .{1,4}Ron/.test(await c.send(said)), said);
    await c.send(ADDRESS);
    await c.send('yes');
    assert.deepEqual(c.done.map((d) => d.slice(0, 4)), [['r1', 'pickup', ADDRESS, true], ['r2', 'pickup', ADDRESS, true]], said);
  }
  const at = spot({ open: [REQUEST, RON] });
  assert.match(await at.send('both are ready for pickup', {}, { intent: 'handover', how: 'pickup' }), /^Where can Ethan Levi and Ron pick up/);
});

test('"both" never adds a second copy, and "no, delete" takes back what was just added', async () => {
  const c = spot({ open: [] });
  c.deps.interpret = async () => ({ items: [], rest: 'leave', second_copies: ['Live Like a Founder'] });
  assert.match(await c.photo(), /already on your shelf/);
  await c.send('Both');
  assert.deepEqual(c.added, []);

  const d = spot({ open: [], books: [{ title: 'Emma', author: '', isbn: '', confidence: 'high', box: null }] });
  d.deps.myBooks = async () => [{ id: 'new0', title: 'Emma', author: '', status: 'available', who: 'A member', due: '' }];
  await d.photo();
  assert.match(await d.send('No delete'), /^Remove Emma from your shelf\?/);
  await d.send('yes');
  assert.deepEqual(d.removed, ['new0']);
});

test('"remind Ron to pick it up": asked first, only for a book that is waiting', async () => {
  const c = spot();
  const remind = { intent: 'remind' };
  assert.match(await c.send('remind Ron to pick up the book', {}, { ...remind, person: 'Ron' }), /^Remind Ron to pick up Live Like a Founder/);
  assert.deepEqual(c.done, []);
  assert.match(await c.send('yes'), /^Ron already got a reminder today/);
  assert.match(await c.send('remind them both to pick up', {}, remind), /^Remind Ethan Levi and Ron/);
  assert.equal(await c.send('yes'), '✓ I sent Ethan Levi a reminder.\nRon already got a reminder today.');
  assert.match(await c.send('remind them to come get the books', {}, remind), /^Which one\?/);
  assert.match(await c.send('both'), /^Remind Ethan Levi and Ron/);
  await c.send('no');
  assert.equal(c.done.length, 3);

  // One who has no idea where it is yet, and a book that is late.
  const unplanned = spot({ open: [REQUEST] });
  await unplanned.send('remind Ethan to pick it up', {}, { ...remind, person: 'Ethan' });
  assert.equal(unplanned.done.length, 0);
  const late = spot();
  late.deps.myBooks = async () => [{ id: 'x', title: 'Dune', status: 'checked_out', who: 'Dana', due: '2026-01-01' }];
  assert.match(await late.send('remind them', {}, remind), /reminder about Dune/);
});

test('the photo reaches the borrower only as a link that expires, and goes with the plan', async () => {
  seed();
  files.clear();
  const photo = { data: PNG };
  assert.equal(await lender('arrangeHandover', { request_id: 'r1', action: 'photo', photo }), 409); // no place yet
  await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS, photo });
  const [first] = files;
  assert.match(first, /^r1\//);
  assert.equal(texts.length, 2); // the address with its button, then the photo
  assert.match(texts[1].MediaUrl, /\/sign\/handover\/r1\/.*token=/);
  assert.match(texts[1].Body, /This is where it is/);
  assert.match((await ethan('arrangeHandover', { request_id: 'r1', action: 'view' })).photo_url, /token=/);
  assert.equal(await eve('arrangeHandover', { request_id: 'r1', action: 'view' }), 404);

  // Another photo replaces it, and says so in one message.
  await lender('arrangeHandover', { request_id: 'r1', action: 'photo', text: 'behind the shoes', photo });
  assert.equal(texts.length, 3);
  assert.match(texts[2].Body, /^📷 Shimon sent a photo of where Six Days is waiting for you\.\n\nbehind the shoes$/);
  assert.doesNotMatch(texts[2].Body, /Oak/);
  assert.equal(plan().text, `${ADDRESS}, behind the shoes`);
  assert.equal(files.size, 1);
  assert.ok(!files.has(first));

  assert.equal(await ethan('arrangeHandover', { request_id: 'r1', action: 'photo', photo }), 404);
  assert.equal(await lender('arrangeHandover', { request_id: 'r1', action: 'photo', photo: 'drafts/u2/00000000-0000-4000-8000-000000000000.jpg' }), 400);
  assert.equal(await lender('arrangeHandover', { request_id: 'r1', action: 'photo', photo: { data: 'bm8=' } }), 400);
  await ethan('respondLendingRequest', { request_id: 'r1', action: 'handover' });
  assert.equal(files.size, 0);
});

test('a reminder goes out at most once a day, and never for a book that is not waiting', async () => {
  seed();
  const remind = () => lender('arrangeHandover', { request_id: 'r1', action: 'remind' });
  assert.equal((await remind()).sent, false);
  await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
  assert.equal(await ethan('arrangeHandover', { request_id: 'r1', action: 'remind' }), 404);
  emails = []; texts = [];
  assert.equal((await remind()).sent, true);
  assert.match(texts[0].ContentSid, /pickup_reminder/);
  assert.equal(emails.length, 0); // WhatsApp or email, never both
  assert.equal((await remind()).sent, 'already');
  assert.equal(texts.length, 1);
  assert.ok(tables.lending_requests[0].extra.handover_checks.borrower); // Dewey's own question isn't asked too

  seed();
  tables.whatsapp_links = [];
  await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
  emails = [];
  assert.equal((await remind()).sent, true);
  assert.match(emails[0].subject, /still waiting for you/);
  assert.doesNotMatch(JSON.stringify(emails), /Oak|1234/);
});

test('photos that belong to no plan are swept away', async () => {
  const { sweepPhotos } = await import('../server/shared/handoverPhoto.js');
  const old = new Date(Date.now() - 2 * 3600000).toISOString();
  const tree = { '': ['r1', 'r9', 'drafts'], drafts: ['u'], r1: ['a.jpg', 'b.jpg'], r9: ['c.jpg'], 'drafts/u': ['d.jpg'] };
  const gone = [];
  const bucket = { list: async (f) => ({ data: tree[f].map((name) => ({ name, created_at: old })) }), remove: async (p) => { gone.push(...p); return {}; } };
  await sweepPhotos(bucket, new Set(['r1/a.jpg']));
  assert.deepEqual(gone.sort(), ['r1/b.jpg', 'r9/c.jpg']); // a draft has a day
});

test('a courier or cancelling, offered once, and every likely answer', async () => {
  const offer = (over = {}) => {
    const c = spot({ open: [{ ...REQUEST, role: 'borrower', who: 'Shimon', title: 'Six Days: How It Went', plan: { ...PLAN, photo: 'r1/a.jpg' }, ...over }] });
    c.deps.sentRequests = async () => [{ id: 'r1', book_id: 'b1', title: 'Six Days: How It Went', name: 'Shimon', status: 'approved', due: '' }];
    const load = c.deps.loadState;
    let first = true;
    c.deps.loadState = async () => (first ? (first = false, { lang: 'en', hand: { step: 'courier', id: 'r1', role: 'borrower', title: 'Six Days', who: 'Shimon', at: Date.now() } }) : load());
    return c;
  };
  for (const said of ['yes', 'Courier please', 'Can you have it delivered?', 'How much is a courier?', 'שליח בבקשה']) {
    const c = offer();
    const r = await c.send(said);
    assert.match(typeof r === 'string' ? r : r.text, /^I told Shimon you'd like a courier/, said);
    assert.deepEqual(c.done[0], ['r1', 'courier'], said);
    assert.doesNotMatch(JSON.stringify(c.recorded), /Oak/);
  }
  for (const said of ['cancel', 'Cancel', "I don't need it anymore", 'please cancel it', 'ביטול']) {
    const c = offer();
    assert.match(await c.send(said), /Six Days.*(Shimon|\?)/s, said);
    assert.deepEqual(c.done, [], said);
    await c.send('yes');
    assert.deepEqual(c.done, [['cancel_request', 'r1']], said);
  }
  const later = offer();
  assert.match(await later.send('not yet'), /^No problem/);
  const have = offer();
  assert.match(await have.send('I already have it', {}, { intent: 'picked_up' }), /^Shall I tell Shimon that you have Six Days now/);
  const no = offer();
  await no.send("No courier, I'll come today", {}, { intent: 'handover' });
  assert.deepEqual(no.done, []);
  const c = offer();
  await c.tap('hand:courier:r1');
  assert.deepEqual(c.done, [['r1', 'courier']]);
  assert.match(await c.tap('hand:cancel:r1'), /^Cancel your request to borrow Six Days from Shimon\?/);
});

test('the courier offer reaches the borrower once, and a yes reaches the lender once', async () => {
  seed();
  tables.whatsapp_links.push({ id: 'l1', phone: '+972500000001', user_id: 'u1' });
  tables.whatsapp_contacts.push({ id: 'c1', address: 'whatsapp:+972500000001', sender: 'whatsapp:+12165009420', user_email: 'lender@example.com', last_inbound_at: new Date().toISOString() });
  const offer = () => lender('arrangeHandover', { request_id: 'r1', action: 'remind', courier: true });
  assert.equal((await offer()).sent, false);
  await lender('arrangeHandover', { request_id: 'r1', action: 'pickup', text: ADDRESS });
  await lender('arrangeHandover', { request_id: 'r1', action: 'remind' });
  emails = []; texts = [];
  assert.equal((await offer()).sent, true); // a reminder yesterday doesn't stop it
  assert.match(texts[0].ContentSid, /courier_offer/);
  assert.equal((await offer()).sent, 'already');
  assert.equal(texts.length, 1);
  assert.doesNotMatch(JSON.stringify([texts, emails]), /Oak|1234/);
  assert.equal((tables.users[1].extra.agent_state ?? tables.users[1].agent_state).hand.step, 'courier');
  assert.equal(await lender('arrangeHandover', { request_id: 'r1', action: 'courier' }), 404);
  await ethan('arrangeHandover', { request_id: 'r1', action: 'courier' });
  await ethan('arrangeHandover', { request_id: 'r1', action: 'courier' });
  assert.equal(texts.length, 2);
  assert.match(texts[1].Body, /^Ethan Levi would like a courier/);
  assert.equal(plan().text, ADDRESS); // where to pick it up is still there
});
