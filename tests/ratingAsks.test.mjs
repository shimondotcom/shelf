// "How many stars would you give Dana?": whom Dewey asks when a book comes back, once, and what
// counts as an answer.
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
process.env.RATING_ASKS_SINCE = new Date(Date.now() - 3 * 86400000).toISOString();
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
const { readRate, rateMessage } = await import('../server/agent/rate.js');

const HOUR = 3600000;
const DAY = 24 * HOUR;
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const home = { lat: 31.8, lng: 35.2, address: 'Jerusalem' };
const loan = (id, more = {}) => ({ id, book_id: `b_${id}`, library_id: 'lib1', book_title: 'Six Days', borrower_email: 'ethan@example.com', borrower_name: 'Ethan Levi', status: 'returned_on_time', checked_out_date: ago(9 * DAY).slice(0, 10), returned_date: ago(0).slice(0, 10), updated_date: ago(HOUR), extra: {}, ...more });

const seed = ({ whatsapp = true, loans = [loan('h1')], reviews = [] } = {}) => {
  emails = []; texts = [];
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'lender@example.com', full_name: 'Shimon', extra: {} }, { id: 'u2', email: 'ethan@example.com', full_name: 'Ethan Levi', extra: {} }],
    libraries: [{ id: 'lib1', owner_email: 'lender@example.com', owner_name: 'Shimon', ...home, extra: {} }, { id: 'lib2', owner_email: 'ethan@example.com', owner_name: 'Ethan Levi', ...home, extra: {} }],
    lending_history: loans, reviews,
    whatsapp_links: whatsapp ? [{ id: 'l2', phone: '+972500000002', user_id: 'u2' }] : [],
    whatsapp_contacts: whatsapp ? [{ id: 'c2', address: 'whatsapp:+972500000002', sender: 'whatsapp:+12165009420', user_email: 'ethan@example.com', last_inbound_at: ago(2 * HOUR) }] : [],
  });
};
const run = () => invokeFunction('sendRatingAsks', {}).then((r) => r.data);
const asks = (i = 0) => tables.lending_history[i].extra?.rating_asks || tables.lending_history[i].rating_asks || {};
const stateOf = (i) => tables.users[i].extra?.agent_state || tables.users[i].agent_state;

test('each is asked once, on WhatsApp or by email', async () => {
  seed();
  assert.equal((await run()).asked, 2);
  assert.equal(texts.length, 1);
  assert.equal(texts[0].Body, 'You returned Six Days to Shimon. How many stars would you give Shimon as a lender? Reply with a number from 1 to 5. Shimon will see your rating.');
  assert.deepEqual(emails.map((e) => [e.to, e.subject]), [['lender@example.com', 'How many stars would you give Ethan Levi?']]);
  assert.doesNotMatch(emails[0].html, /ethan@example\.com/);
  assert.ok(asks().lender && asks().borrower);
  assert.equal(stateOf(1).rate.about, 'lender');
  await run();
  assert.equal(texts.length + emails.length, 2);
});

test('who is not asked', async () => {
  const nobody = async (what, why) => { seed(what); await run(); assert.equal(texts.length + emails.length, 0, why); };
  await nobody({ loans: [loan('h1', { returned_date: ago(5 * DAY).slice(0, 10), updated_date: ago(5 * DAY) })] }, 'before it was turned on');
  await nobody({ loans: [loan('h1', { status: 'out', returned_date: null })] }, 'not back');
  await nobody({ loans: [loan('h1', { checked_out_date: ago(0).slice(0, 10) })] }, 'the same day');
  await nobody({ loans: [loan('h1', { updated_date: ago(5 * 60000) })] }, 'just now');
  await nobody({ loans: [loan('h1', { borrower_email: 'lender@example.com' })] }, 'their own book');
  await nobody({ reviews: [{ id: 'r1', lending_history_id: 'h1' }, { id: 'r2', lending_history_id: 'h1', extra: { about: 'lender' }, about: 'lender' }] }, 'both rated');
  seed();
  tables.shelf_partners = [{ id: 'p', inviter_email: 'lender@example.com', invitee_email: 'ethan@example.com', status: 'accepted' }];
  await run();
  assert.equal(texts.length + emails.length, 0, 'one shelf');
  const since = process.env.RATING_ASKS_SINCE;
  delete process.env.RATING_ASKS_SINCE;
  await nobody({}, 'turned off');
  process.env.RATING_ASKS_SINCE = since;
});

test('several books back from one person are one question', async () => {
  seed({ loans: [loan('h1'), loan('h2')] });
  assert.equal((await run()).asked, 2);
  assert.ok(asks(0).lender && asks(1).lender && asks(0).borrower && asks(1).borrower);
  await run();
  assert.equal(texts.length + emails.length, 2);
});

test('not while they are talking with Dewey', async () => {
  seed();
  tables.whatsapp_contacts[0].last_inbound_at = ago(60000);
  await run();
  assert.equal(texts.length, 0);
  assert.ok(!asks().borrower && asks().lender);
});

const rate = { loan_id: 'h1', about: 'lender', who: 'Shimon', title: 'Six Days', at: Date.now() - HOUR, last: true };
test('what counts as an answer', () => {
  for (const [said, n] of [['5', 5], ['4!', 4], ['3/5', 3], ['5 stars', 5], ['⭐⭐⭐⭐', 4], ['Five.', 5], ['חמש', 5], ['4 כוכבים', 4], ['٤', 4], ['५', 5], ['cinco estrellas', 5], ['4 von 5', 4], ['5 star', 5]]) {
    assert.deepEqual(readRate(said, { rate }), { rating: n }, said);
  }
  for (const said of ['6', '0', '15', 'page 5', '5 books', 'Dune', 'great', '1984', '']) assert.equal(readRate(said, { rate }), null, said);
  assert.deepEqual(readRate('no thanks', { rate }), { no: true });
  const later = { ...rate, last: false };
  assert.equal(readRate('5', { rate: later }), null);
  assert.deepEqual(readRate('5 stars', { rate: later }), { rating: 5 });
  // A reading check-in came after it, so the number is a page.
  assert.equal(readRate('5', { rate, reading: { ask: 'page', at: Date.now() } }), null);
  assert.equal(readRate('no', { rate, hand: { step: 'check', at: Date.now() } }), null);
  assert.equal(readRate('5', { rate: { ...rate, at: Date.now() - 8 * DAY } }), null);
  assert.match(rateMessage('en', { ...rate, about: 'borrower' }), /^Shimon returned your book Six Days\. .* as a borrower\?/);
});

function chat(state = { rate }) {
  const done = [];
  const deps = {
    loadState: async () => structuredClone(state), saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'x', classify: async () => ({ intent: 'got_back', title: '', person: '', author: '', until: '', days: 0 }), openRequests: async () => [], openExtensions: async () => [], contacts: async () => [],
    findBooks: async () => ({ mine: [], elsewhere: 0 }), borrowedBooks: async () => [],
    myBooks: async () => [{ id: 'b1', title: 'Dune', author: '', status: 'checked_out', who: 'Dana', due: '' }],
    doTask: async () => ({ awaiting: false, rate: { loan_id: 'h9', about: 'borrower', who: 'Dana', title: 'Dune' } }),
    rate: async (_u, id, about, n) => { done.push([id, about, n]); },
  };
  return { done, send: async (text) => (await handleMessage({ user: { id: 'u', email: 'me@example.com' }, text }, deps)).replies[0] };
}

test('a number is saved, can be corrected, and later means something else', async () => {
  const c = chat();
  assert.equal(await c.send('5'), '✓ Saved: 5 out of 5 for Shimon. Thank you!');
  assert.match(await c.send('4'), /4 out of 5/);
  assert.deepEqual(c.done, [['h1', 'lender', 5], ['h1', 'lender', 4]]);
  await c.send('she returned it');
  assert.equal(c.done.length, 2);
  assert.equal(await chat().send('no'), 'No problem!');
});

test('asked in the answer to whoever says the book is back', async () => {
  const c = chat({});
  assert.match(await c.send('she returned it'), /Mark Dune as back from Dana\?/);
  assert.match(await c.send('yes'), /^✓ Dune is back on your shelf\.[\s\S]*\n\nHow many stars would you give Dana as a borrower\?/);
  await c.send('3');
  assert.deepEqual(c.done, [['h9', 'borrower', 3]]);
});

test('only the two people in the loan can rate each other', async () => {
  seed();
  const review = (actorEmail, about) => invokeFunction('submitReview', { lending_history_id: 'h1', about, rating: 5, in_chat: true }, { actorEmail }).then(() => 200, (e) => e.status);
  tables.users.push({ id: 'u3', email: 'eve@example.com', full_name: 'Eve', extra: {} });
  assert.equal(await review('eve@example.com', 'lender'), 404);
  assert.equal(await review('lender@example.com', 'lender'), 404);
  assert.equal(await review('ethan@example.com', 'lender'), 200);
  assert.deepEqual(emails.map((e) => e.to), ['lender@example.com']); // whoever rated already heard from Dewey
});
