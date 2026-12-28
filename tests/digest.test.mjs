// The weekly message about new books: who hears about which books, where, and how to stop it.
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 'token';
process.env.RESEND_API_KEY = 'test';

let tables = {};
let texts = [];
let emails = [];
let failSend = false;
const category = 'MARKETING';
const flat = (r) => ({ ...r.extra, ...r });
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = flat(row)[k.replace('extra->>', '')];
  if (v === 'not.is.null') return have != null;
  if (v.startsWith('eq.')) return String(have ?? '') === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(have));
  throw new Error(`filter ${k}=${v}`);
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host.endsWith('twilio.com')) {
    if (url.pathname.endsWith('/ContentAndApprovals')) {
      return json({ contents: ['new_books', 'reading_week_books', 'reading_week'].map((k) => ({ friendly_name: `shelf_${k}_en_v1`, sid: `HX_${k}`, approval_requests: { status: 'approved', category } })) });
    }
    if (failSend) return json({ message: 'nope' }, 400);
    texts.push(Object.fromEntries(new URLSearchParams(init.body)));
    return json({ sid: 'SM1' }, 201);
  }
  if (url.host === 'api.resend.com') { emails.push(JSON.parse(init.body)); return json({ id: 'e1' }); }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  if (init.method === 'POST') {
    const added = [body].flat();
    if (added.some((a) => a.id && rows.some((r) => r.id === a.id))) return json({ code: '23505', message: 'duplicate key value' }, 409);
    for (const a of added) rows.push({ id: `x${rows.length + 1}`, ...a });
    return reply(rows.slice(-added.length));
  }
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'PATCH') hits.forEach((r) => Object.assign(r, body));
  if (init.method === 'DELETE') tables[url.pathname.split('/').pop()] = rows.filter((r) => !hits.includes(r));
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { forgetMissed, missedNews } = await import('../server/shared/newBooks.js');
const { isUsNumber } = await import('../server/shared/whatsapp.js');
const { handlers } = await import('../server/registry.js');
const { alertCommand, handleAlertReply } = await import('../server/agent/alerts.js');
const { newBooksList, newBooksText, weeklyListCommand } = await import('../server/agent/newBooks.js');
const { REPLIES } = await import('../server/agent/lang.js');
const { TEMPLATES } = await import('../server/shared/whatsappTemplates.js');
setRegistry(handlers);

// Noa owns the books. Dana is her friend and is on WhatsApp; Sam only shares a group with her
// and uses email; Lee is a stranger.
const HOUR = 3600000;
function setUp({ on = true, hoursAgo = 2, dana = {}, noa = {} } = {}) {
  process.env.NEW_BOOKS_ENABLED = String(on);
  texts = []; emails = []; failSend = false;
  tables = {
    users: [
      { id: 'noa', email: 'noa@example.com', full_name: 'Noa Levi', ...noa, extra: {} },
      { id: 'dana', email: 'dana@example.com', full_name: 'Dana', extra: { ...dana } },
      { id: 'sam', email: 'sam@example.com', full_name: 'Sam', extra: {} },
      { id: 'lee', email: 'lee@example.com', full_name: 'Lee', extra: {} },
    ],
    libraries: [{ id: 'lib', owner_email: 'noa@example.com', owner_name: 'Noa Levi', owner_username: 'noa', slug: 'books' }],
    connections: [{ id: 'c1', status: 'accepted', requester_email: 'Noa@example.com', recipient_email: 'dana@example.com' }],
    group_memberships: ['noa', 'dana', 'sam'].map((n) => ({ id: `m-${n}`, group_id: 'g1', group_name: 'Book Club', user_email: `${n}@example.com`, status: 'active' })),
    whatsapp_links: [{ id: 'l1', user_id: 'dana', phone: '+972500000000' }],
    whatsapp_contacts: [{ id: 'k1', address: 'whatsapp:+972500000000', sender: 'whatsapp:+12165009420', user_email: 'dana@example.com', last_inbound_at: new Date(Date.now() - hoursAgo * HOUR).toISOString() }],
  };
}
const add = async (title, data = {}) => (await invokeFunction('createBook', { bookData: { library_id: 'lib', title, ...data } }, { actorEmail: 'noa@example.com' })).data.book;
const send = async () => (await invokeFunction('sendWeeklyDigest', {})).data;
const pending = () => tables.notification_queue.filter((e) => e.status === 'pending').length;

test('friends and group members hear once, each in one place, and strangers never', async () => {
  setUp();
  for (const title of ['Piranesi', 'Dune']) await add(title);
  const hidden = await add('My Diary', { status: 'personal', only_me: true });
  assert.ok(hidden);
  assert.deepEqual([...new Set(tables.notification_queue.map((e) => e.recipient_email))].sort(), ['dana@example.com', 'sam@example.com']);
  const out = await send();
  assert.deepEqual([out.messagesSent, out.emailsSent, pending()], [1, 1, 0]);
  assert.match(texts[0].Body, /Piranesi \(Noa Levi\)/);
  assert.equal(emails[0].to, 'sam@example.com');
  assert.match(emails[0].html, /New in your groups[\s\S]*Book Club[\s\S]*Piranesi/);
  assert.doesNotMatch(texts[0].Body + emails[0].html, /My Diary|noa@example/);
  await send();
  assert.deepEqual([texts.length, emails.length], [1, 1], 'nothing new, nothing sent');
});

test('what someone can no longer borrow is left out', async () => {
  setUp();
  const book = await add('Piranesi');
  await add('Dune');
  tables.books.find((b) => b.id === book.id).status = 'checked_out';
  tables.connections = [];
  tables.group_memberships = tables.group_memberships.filter((m) => m.id !== 'm-sam');
  await send();
  assert.equal(emails.length, 0);
  assert.match(texts[0].Body, /Dune/, 'still in the same group');
  assert.doesNotMatch(texts[0].Body, /Piranesi/);
  setUp();
  await add('Dune');
  tables.users[0].share_books_with_groups = false;
  await send();
  assert.deepEqual([texts.length, emails.length], [1, 0]);
});

test('until it is switched on, only the email about friends\' books goes out', async () => {
  setUp({ on: false });
  await add('Piranesi');
  await send();
  assert.deepEqual([texts.length, emails.map((e) => e.to), pending()], [0, ['dana@example.com'], 0]);
  assert.match(emails[0].html, /New on your friends[\s\S]*Piranesi/);
});

test('after a day it is the approved template, and email when WhatsApp can\'t deliver', async () => {
  setUp({ hoursAgo: 48 });
  await add('Piranesi');
  await send();
  assert.equal(texts[0].ContentSid, 'HX_new_books');
  assert.deepEqual(JSON.parse(texts[0].ContentVariables), { 1: '"Piranesi" (Noa Levi)' });
  setUp();
  failSend = true;
  await add('Piranesi');
  await send();
  assert.deepEqual([texts.length, emails.map((e) => e.to).sort()], [0, ['dana@example.com', 'sam@example.com']]);
  setUp({ dana: { alert_channel: 'email' } });
  await add('Piranesi');
  await send();
  assert.deepEqual([texts.length, emails.length], [0, 2]);
});

test('a US number gets the email, because WhatsApp drops marketing messages there', async () => {
  setUp({ hoursAgo: 48 });
  tables.whatsapp_links[0].phone = '+12025550100';
  tables.whatsapp_contacts[0].address = 'whatsapp:+12025550100';
  await add('Piranesi');
  await send();
  assert.deepEqual([texts.length, emails.map((e) => e.to).sort()], [0, ['dana@example.com', 'sam@example.com']]);
});

const DANA = '12025550100@phone.shelf.is';
// Dana joined on WhatsApp with this number, and has no email on Shelf.
function phoneOnly(phone) {
  setUp({ hoursAgo: 48 });
  tables.users[1].email = DANA;
  tables.connections[0].recipient_email = DANA;
  tables.group_memberships[1].user_email = DANA;
  Object.assign(tables.whatsapp_links[0], { phone });
  Object.assign(tables.whatsapp_contacts[0], { address: `whatsapp:${phone}`, user_email: DANA });
}

test('a Canadian number gets it on WhatsApp', async () => {
  phoneOnly('+16475550100');
  await add('Piranesi');
  await send();
  assert.equal(texts[0].ContentSid, 'HX_new_books');
  assert.equal(tables.users[1].extra.books_missed, undefined);
  for (const [n, us] of [['whatsapp:+12025550100', true], ['+16475550100', false], ['whatsapp:+972541234567', false], ['+18765550100', true]]) assert.equal(isUsNumber(n), us, n);
});

test('a US number without an email hears from Dewey the next time they write, once', async () => {
  const api = { asServiceRole: { entities: createEntities(admin) } };
  const { entities } = api.asServiceRole;
  const state = { updated_at: new Date().toISOString() };
  const kinds = [];
  const deps = {
    loadState: async () => structuredClone(state), saveState: async () => {}, shelfUrl: () => '', joinByCode: async () => null,
    missedBooks: (u) => missedNews(api, u), toldMissed: (u) => forgetMissed(entities, u),
    record: async (_u, e) => { kinds.push(e); },
  };
  const write = async (text) => (await handleMessage({ user: await entities.User.get('dana'), text }, deps)).replies.join('\n');
  const missed = async () => { phoneOnly('+12025550100'); await add('Piranesi'); await send(); };

  await missed();
  assert.deepEqual([texts.length, emails.map((e) => e.to)], [0, ['sam@example.com']]);
  assert.match(await write('hi'), /Hi Dana[\s\S]*new books you can borrow: "Piranesi" \(Noa Levi\)\. To see them all, text "books"/);
  assert.doesNotMatch(JSON.stringify(kinds), /Noa Levi/, 'whose book it is stays out of the record');
  assert.doesNotMatch(await write('hi'), /new books/);

  await missed();
  assert.doesNotMatch(await write('that is wrong'), /new books/, 'not under an apology');
  assert.match(await write('thanks'), /new books/);

  const quiet = async (change) => { await missed(); change(); assert.doesNotMatch(await write('hi'), /new books/); };
  await quiet(() => { tables.whatsapp_contacts[0].stopped_at = new Date().toISOString(); });
  await quiet(() => { tables.users[1].extra.new_books_off = true; });
  await quiet(() => { tables.books[0].status = 'checked_out'; });
  await quiet(() => { tables.users[1].extra.books_missed.at = new Date(Date.now() - 8 * 24 * HOUR).toISOString(); });
});

test('stopping it stops both, and unsubscribing from emails counts', async () => {
  setUp();
  await add('Piranesi');
  const entities = { User: { update: async (id, d) => Object.assign(tables.users.find((u) => u.id === id).extra, d) } };
  const tap = (payload, text = '') => handleAlertReply({ user: { id: 'dana', email: 'dana@example.com' }, contact: { lang: 'en' }, text, payload }, { entities });
  assert.match((await tap('books:stop'))[0], /no more weekly list/);
  await send();
  assert.deepEqual([texts.length, emails.map((e) => e.to)], [0, ['sam@example.com']]);
  assert.match((await tap(null, 'start weekly list'))[0], /^✓/);
  await add('Dune');
  tables.email_preferences = ['dana', 'sam'].map((n) => ({ id: n, email: `${n}@example.com`, marketing_unsubscribed: true }));
  emails = [];
  await send();
  assert.deepEqual([texts.length, emails.length, pending()], [0, 0, 0]);
});

test('the Sunday reading summary carries the new books, so Monday stays quiet', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T16:05:00Z') });
  setUp({ dana: { reading_week: { zone: 'Asia/Jerusalem' } } });
  tables.reading = [{ id: 'r1', user_email: 'dana@example.com', title: 'Emma', page: 52, status: 'reading', log: [{ day: '2026-12-18', page: 40, from: 10 }, { day: '2026-12-20', page: 52, from: 40 }], read_at: '2026-12-20' }];
  await add('Piranesi');
  await invokeFunction('sendReadingWeek', {});
  assert.equal(texts.length, 1);
  assert.match(texts[0].Body, /42 pages[\s\S]*Piranesi/);
  await send();
  assert.deepEqual([texts.length, emails.length], [1, 1], 'only Sam, by email');
});

test('the words work in every language', () => {
  const books = Array.from({ length: 9 }, () => ({ title: 'A Very Long Title That Goes On And On: with a subtitle', owner: 'Someone With A Really Long Name Indeed' }));
  for (const lang of ['en', ...Object.keys(REPLIES)]) {
    const text = newBooksText(books, lang);
    const quoted = [...text.matchAll(/["„«“]\s?([^"”“»]+?)\s?["”“»]/g)].map((m) => m[1]).pop();
    assert.equal(weeklyListCommand(quoted), 'books_off', `${lang}: ${quoted}`);
    assert.equal(alertCommand(quoted), null, lang);
    const back = lang === 'en' ? 'start weekly list' : Object.entries(REPLIES[lang]).find(([en]) => en.startsWith('OK, no more weekly list'))[1].match(/["„«“]\s?([^"”“»]+?)\s?["”“»]/)[1];
    assert.equal(weeklyListCommand(back), 'books_on', `${lang}: ${back}`);
    assert.ok(newBooksList(books, lang).length <= 200, lang);
  }
  assert.equal(TEMPLATES.new_books.samples.length, 1);
});
