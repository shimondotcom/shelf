// Reminders about unanswered borrow requests: when, how often, and what a late yes does.
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';

delete process.env.TWILIO_ACCOUNT_SID;

const tables = {};
const emails = [];
const texts = [];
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
  const twilio = url.host.endsWith('twilio.com');
  const body = init.body && !twilio ? JSON.parse(init.body) : null;
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(body); return json({ id: 'e' }); }
  if (twilio) {
    if (!/Messages/.test(url.pathname)) return json({ contents: [{ friendly_name: templateName('request_reminder', 'en'), sid: 'HXone', approval_requests: { status: 'approved', category: 'UTILITY' } }] });
    texts.push(Object.fromEntries(new URLSearchParams(String(init.body))));
    return json({ sid: 'SM1' });
  }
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
const { templateName } = await import('../server/shared/whatsappTemplates.js');
const { endsToday, messagesDue, dueDateNow } = await import('../server/shared/borrowRequests.js');
const { buildEmail } = await import('../server/functions/sendRequestReminders.js');
const { emailKit } = await import('../server/shared/emailLanguage.js');

const now = new Date('2026-12-25T09:00:00Z');
const ago = (days) => new Date(now.getTime() - days * 86400000).toISOString();
const free = () => ({ status: 'available' });
const ask = (id, days, more = {}) => ({ id, book_id: id, owner_email: 'Lender@example.com', created_date: ago(days), ...more });
const due = (requests, bookOf = free) => [...messagesDue(requests, bookOf, now)].map(([email, { last, requests: rs }]) => [email, last ? 'last' : 'remind', rs.map((r) => r.id)]);
const ends = (days, more) => endsToday(ask('a', days, { status: 'pending', ...more }), now);

test('a lender hears after 3 days, about everything that has waited that long, and once', () => {
  assert.deepEqual(due([ask('a', 2)]), []);
  assert.deepEqual(due([ask('b', 4), ask('a', 5), ask('c', 1)]), [['lender@example.com', 'remind', ['a', 'b']]]);
  assert.deepEqual(due([ask('a', 5, { reminders: 1, reminded_at: ago(1) })]), []);
});

test('on the 6th day comes the warning, also for old requests, but not right after another message', () => {
  assert.deepEqual(due([ask('a', 6, { reminders: 1, reminded_at: ago(3) }), ask('old', 130, { reminders: 2, reminded_at: ago(3) }), ask('c', 4)]), [['lender@example.com', 'last', ['old', 'a']]]);
  assert.deepEqual(due([ask('a', 6, { reminders: 2, reminded_at: ago(1) })]), []);
  assert.deepEqual(due([ask('a', 7, { warned_at: ago(1) })]), []);
});

test('it ends on the 7th day, only after a warning on an earlier day', () => {
  assert.equal(ends(130), false);
  assert.equal(ends(7, { warned_at: ago(0) }), false);
  assert.equal(ends(7, { warned_at: ago(1) }), true);
  assert.equal(ends(7, { warned_at: ago(1), status: 'approved' }), false);
  // The book was lent out meanwhile: a fresh warning first.
  assert.equal(ends(40, { warned_at: ago(20) }), false);
  assert.deepEqual(due([ask('a', 40, { warned_at: ago(20) })]), [['lender@example.com', 'last', ['a']]]);
  // The warning can't be sent: three days of trying.
  assert.equal(ends(9, { warn_tried: ago(2) }), false);
  assert.equal(ends(9, { warn_tried: ago(3) }), true);
  assert.equal(ends(90, { warn_tried: ago(60) }), false);
});

test('someone who has the book in hand keeps their request, with one more reminder', () => {
  assert.equal(ends(20, { in_hand: true, warned_at: ago(1) }), false);
  assert.deepEqual(due([ask('a', 9, { in_hand: true, reminders: 1, reminded_at: ago(6) })]), []);
  // A few seconds earlier in the day still counts as a week later.
  const reminded_at = new Date(now.getTime() - 7 * 86400000 + 20000).toISOString();
  assert.deepEqual(due([ask('a', 10, { in_hand: true, reminders: 1, reminded_at })]), [['lender@example.com', 'remind', ['a']]]);
  assert.deepEqual(due([ask('a', 40, { in_hand: true, reminders: 2, reminded_at: ago(30) })]), []);
});

test('requests made on different days don\'t mean a reminder every day', () => {
  assert.deepEqual(due([ask('a', 4, { reminders: 1, reminded_at: ago(1) }), ask('b', 3)]), []);
});

test('nothing about a book that is lent out or gone', () => {
  assert.deepEqual(due([ask('a', 5)], () => ({ status: 'checked_out' })), []);
  assert.deepEqual(due([ask('a', 9)], () => undefined), []);
});

test('a late yes gives the borrower the days they asked for', () => {
  assert.equal(dueDateNow({ requested_date: '2026-08-18', due_date: '2026-09-18' }, now), '2027-01-25');
  assert.equal(dueDateNow({ requested_date: '2026-12-20', due_date: '2027-01-10' }, now), '2027-01-10');
  assert.equal(dueDateNow({ requested_date: '2026-12-20', due_date: null }, now), null);
});

test('the email lists each book, with names escaped', () => {
  const html = buildEmail({ name: 'Dana Cohen', kit: emailKit('en'), items: [
    { title: 'Piranesi', borrower: '<b>Sam</b>', asked: ago(4) }, { title: 'Dune', borrower: 'Noa', asked: ago(5) }] });
  assert.match(html, /2 borrow requests are waiting for you/);
  assert.match(html, /Asked by <strong>&lt;b&gt;Sam/);
  assert.match(html, /Piranesi[\s\S]*Dune/);
});

test('the daily job sends one email, counts it, and is quiet the next day', async () => {
  const at = (days) => new Date(Date.now() - days * 86400000).toISOString();
  const request = (id, title) => ({ id, book_id: id, book_title: title, owner_email: 'dana@example.com', requester_email: 'noa@example.com', requester_name: 'Noa', status: 'pending', created_date: at(4), extra: {} });
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'dana@example.com', full_name: 'Dana', extra: {} }],
    books: [{ id: 'a', title: 'Piranesi', status: 'available' }, { id: 'b', title: 'Dune', status: 'available' }],
    lending_requests: [request('a', 'Piranesi'), request('b', 'Dune')],
  });
  const run = async () => (await invokeFunction('sendRequestReminders', {})).data;
  assert.equal((await run()).reminded, 1);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, 'dana@example.com');
  assert.equal(emails[0].subject, '2 borrow requests are waiting for you');
  assert.deepEqual(tables.lending_requests.map((r) => r.extra.reminders), [1, 1]);
  assert.equal((await run()).reminded, 0);
  assert.equal(emails.length, 1);
});

test('the lender is warned once, and the next day the borrower hears once about everything that ended', async () => {
  const start = globalThis.Date;
  const base = start.now();
  let ahead = 0;
  globalThis.Date = class extends start {
    constructor(...args) { super(...(args.length ? args : [base + ahead])); }
    static now() { return base + ahead; }
  };
  try {
    emails.length = 0;
    const request = (id, title, days, more = {}) => ({ id, book_id: id, book_title: title, owner_email: 'dana@example.com', owner_name: 'Dana', requester_email: 'noa@example.com', requester_name: 'Noa', status: 'pending', created_date: new Date(base - days * 86400000).toISOString(), extra: { reminders: 1 }, ...more });
    Object.assign(tables, {
      notifications: [],
      users: [{ id: 'u1', email: 'dana@example.com', full_name: 'Dana', extra: {} }, { id: 'u2', email: 'noa@example.com', full_name: 'Noa', extra: {} }],
      books: [['a', 'Piranesi'], ['b', 'Dune'], ['c', 'Emma'], ['d', 'Ulysses']].map(([id, title]) => ({ id, title, status: id === 'd' ? 'checked_out' : 'available' })),
      lending_requests: [request('a', 'Piranesi', 130), request('b', 'Dune', 6), request('c', 'Emma', 6), request('d', 'Ulysses', 50)],
    });
    const run = async () => (await invokeFunction('sendRequestReminders', {})).data;
    assert.deepEqual(await run(), { reminded: 0, warned: 1, cancelled: 0, pending: 4 });
    assert.equal(emails[0].subject, '3 borrow requests will be cancelled tomorrow');
    assert.match(emails[0].html, /hear from you by tomorrow/);
    assert.equal((await run()).warned, 0);
    assert.equal(emails.length, 1);

    tables.lending_requests[2].status = 'approved'; // answered in time
    ahead = 86400000;
    assert.equal((await run()).cancelled, 2);
    assert.deepEqual(tables.lending_requests.map((r) => r.status), ['cancelled', 'cancelled', 'approved', 'pending']);
    assert.ok(tables.lending_requests[0].extra.unanswered);
    assert.equal(emails.length, 2);
    assert.equal(emails[1].to[0], 'noa@example.com');
    assert.match(emails[1].html, /Piranesi[\s\S]*Dune/);
    assert.deepEqual(tables.notifications.map((n) => n.recipient_email), ['noa@example.com', 'dana@example.com', 'noa@example.com', 'dana@example.com']);
    assert.equal((await run()).cancelled, 0);
  } finally {
    globalThis.Date = start;
  }
});

test('an extra reminder is about one request, on WhatsApp only, and goes out once', async () => {
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' });
  try {
    emails.length = 0;
    const request = (id, title) => ({ id, book_id: id, book_title: title, owner_email: 'dana@example.com', requester_email: 'noa@example.com', requester_name: 'Noa', status: 'pending', created_date: ago(4), extra: { reminders: 2 } });
    Object.assign(tables, {
      users: [{ id: 'u1', email: 'dana@example.com', full_name: 'Dana', extra: {} }],
      books: [{ id: 'a', title: 'Piranesi', status: 'available' }, { id: 'b', title: 'Dune', status: 'available' }],
      lending_requests: [request('a', 'Piranesi'), request('b', 'Dune')],
      whatsapp_links: [{ id: 'l', user_id: 'u1', phone: '+972500000001' }],
      whatsapp_contacts: [{ id: 'c', address: 'whatsapp:+972500000001', user_email: 'dana@example.com', lang: 'en', last_inbound_at: ago(9) }],
      whatsapp_alerts: [],
      notification_queue: [{ id: 'q', category: 'after_shabbat', status: 'held', recipient_email: 'dana@example.com', event_type: 'sendRequestReminders', payload: { at: new Date().toISOString(), lender: 'dana@example.com', request_id: 'b' } }],
    });
    await invokeFunction('sendAfterShabbat', {});
    await invokeFunction('sendAfterShabbat', {});
    assert.equal(texts.length, 1);
    assert.equal(texts[0].ContentSid, 'HXone');
    assert.deepEqual(JSON.parse(texts[0].ContentVariables), { 1: 'Noa', 2: 'Dune', 3: 'b' });
    assert.equal(emails.length, 0);
    assert.deepEqual(tables.lending_requests.map((r) => r.extra.reminders), [2, 3]);
    // Answered meanwhile: nothing to ask.
    tables.lending_requests[0].status = 'approved';
    assert.equal((await invokeFunction('sendRequestReminders', { request_id: 'a' })).data.reminded, 0);
    assert.equal(texts.length, 1);
  } finally {
    delete process.env.TWILIO_ACCOUNT_SID;
  }
});
