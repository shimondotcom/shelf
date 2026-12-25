// The "read for 5 minutes" reminder, from the job to WhatsApp (functions/sendReadingNudges.ts).
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 'token';

const tables = {};
const sent = [];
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
    if (url.pathname.endsWith('/ContentAndApprovals')) return json({ contents: [{ friendly_name: 'shelf_reading_nudge_en_v1', sid: 'HX1', approval_requests: { status: 'approved' } }, { friendly_name: 'shelf_reading_checkin_en_v1', sid: 'HX3', approval_requests: { status: 'approved' } }, { friendly_name: 'shelf_reading_checkin_en_v1_chat', sid: 'HX4' }, { friendly_name: 'shelf_reading_checkin_new_en_v1', sid: 'HX5', approval_requests: { status: 'approved' } }, { friendly_name: 'shelf_reading_week_en_v1', sid: 'HX2', approval_requests: { status: 'approved' } }] });
    sent.push(Object.fromEntries(new URLSearchParams(init.body)));
    return json({ sid: 'SM1' }, 201);
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  if (init.method === 'POST') {
    if (rows.some((r) => r.id === body.id)) return json({ code: '23505', message: 'duplicate key value' }, 409);
    rows.push(body);
    return reply([body]);
  }
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'PATCH') hits.forEach((r) => Object.assign(r, body));
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { dayIn, firstCheckIn, nudgeDay, sureZone } = await import('../server/shared/nudges.js');
setRegistry(handlers);

const zone = 'Asia/Jerusalem';
const now = new Date();
const minutes = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(now)) * 60 + now.getUTCMinutes();
const today = dayIn(zone, now);

function setUp({ hoursAgo = 2, log = [], stopped_at = null, nudge = {} } = {}) {
  sent.length = 0;
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'dana@example.com', extra: { alert_channel: 'email', reading_nudge: { at: minutes, zone, ...nudge }, agent_state: { lang: 'en' } } }, { id: 'u2', email: 'noa@example.com', extra: {} }],
    reading: [{ id: 'r1', user_email: 'dana@example.com', title: 'Dune: Book One', page: 40, status: 'reading', log, read_at: '2026-12-20' }],
    books: [],
    whatsapp_links: [{ id: 'l1', user_id: 'u1', phone: '+972541234567' }],
    whatsapp_contacts: [{ id: 'c1', address: 'whatsapp:+972541234567', sender: 'whatsapp:+1620', user_email: 'dana@example.com', lang: 'en', stopped_at, last_inbound_at: new Date(now - hoursAgo * 3600000).toISOString() }],
    whatsapp_alerts: [],
  });
}
const run = async () => (await invokeFunction('sendReadingNudges', {})).data;
const user = () => flat(tables.users[0]);

test('reminds once, and a number is then the page', async () => {
  setUp();
  assert.deepEqual(await run(), { sent: 1, people: 1 });
  assert.equal(sent[0].Body, "📖 Time to read Dune for 5 minutes. Then tell me what page you get to.\nYou're on page 40.");
  assert.equal(user().agent_state.reading.challenge, true);
  assert.deepEqual([user().reading_nudge.missed, user().agent_state.lang], [1, 'en']);
  assert.equal((await run()).sent, 0);
  // Even if saving had failed, the alert's own key stops a repeat.
  delete tables.users[0].extra.reading_nudge.last;
  assert.equal((await run()).sent, 0);
  assert.equal(sent.length, 1);
});

test('more than a day after their last message it goes as the approved template', async () => {
  setUp({ hoursAgo: 30 });
  assert.equal((await run()).sent, 1);
  assert.deepEqual([sent[0].ContentSid, JSON.parse(sent[0].ContentVariables), sent[0].Body], ['HX1', { 1: 'Dune' }, undefined]);
});

test('nothing after STOP, on a day they read, at another time, or with no book', async () => {
  for (const s of [{ stopped_at: '2026-12-01' }, { log: [{ day: today, page: 40 }] }, { nudge: { at: (minutes + 720) % 1440 } }, { nudge: { missed: 2, last: '2026-12-01' } }, { nudge: { last: dayIn(zone, new Date(now - 2 * 86400000)) } }]) {
    setUp(s);
    assert.equal((await run()).sent, 0, JSON.stringify(s));
  }
  // Two unanswered, and then they read: it comes back.
  setUp({ nudge: { missed: 2, last: '2026-12-01' }, log: [{ day: '2026-12-02', page: 40 }] });
  assert.equal((await run()).sent, 1);
  assert.equal(user().reading_nudge.missed, 1);
  setUp();
  tables.reading = [];
  assert.equal((await run()).sent, 0);
});

test('the daily check-in, for those who said yes to it', async () => {
  // Every day, also the day after the last one, with its buttons.
  const yesterday = dayIn(zone, new Date(now - 86400000));
  setUp({ nudge: { daily: true, last: yesterday, missed: 1 } });
  assert.equal((await run()).sent, 1);
  assert.deepEqual([sent[0].ContentSid, JSON.parse(sent[0].ContentVariables)], ['HX4', { 1: 'Dune' }]);
  assert.deepEqual([user().agent_state.reading.checkin, user().reading_nudge.missed], [true, 2]);
  assert.equal((await run()).sent, 0);
  setUp({ hoursAgo: 30, nudge: { daily: true } });
  await run();
  assert.equal(sent[0].ContentSid, 'HX3');
  // With no book he asks for one.
  setUp({ hoursAgo: 30, nudge: { daily: true } });
  tables.reading = [];
  await run();
  assert.equal(sent[0].ContentSid, 'HX5');
  assert.equal(user().agent_state.reading.ask, 'start');
  // In other languages it's plain text.
  setUp({ nudge: { daily: true } });
  tables.users[0].locale = 'es';
  await run();
  assert.match(sent[0].Body, /^📖 ¿Leíste Dune hoy.*no, gracias/s);
  // Not on a day they told him their page, nor after two unanswered.
  for (const s of [{ log: [{ day: today, page: 40 }], nudge: { daily: true } }, { nudge: { daily: true, missed: 2, last: yesterday } }]) {
    setUp(s);
    assert.equal((await run()).sent, 0);
  }
});

test('a foreign number, and where someone probably is', async () => {
  const { guessZone, zoneOf } = await import('../server/shared/nudges.js');
  const IL = 'Asia/Jerusalem';
  const us = { phone_number: '+17185550100' };
  const morning = new Date('2026-12-25T07:42:00Z'); // 9:42 in Israel, 2:42 am in New York
  const evening = new Date('2026-12-25T17:00:00Z'); // 7 pm and noon
  const night = new Date('2026-12-25T01:00:00Z'); // 3 am and 8 pm
  // Through a friend's link only the hour tells; a group is a clue of its own.
  assert.deepEqual([morning, evening, night].map((t) => guessZone(us, IL, {}, t)), [IL, null, null]);
  assert.deepEqual([morning, evening, night].map((t) => guessZone(us, IL, { group: true }, t)), [IL, IL, null]);
  assert.equal(guessZone({ phone_number: '+972500000000' }, IL, { group: true }, morning), null);
  assert.equal(guessZone({}, IL, { group: true }, morning), null);
  assert.equal(guessZone(us, null, { group: true }, morning), null);
  const guessed = { ...us, zone_guess: IL };
  assert.equal(zoneOf(guessed), IL);
  assert.equal(sureZone(guessed), null);
  assert.equal(sureZone({ phone_number: '+447700900000', zone_guess: IL }), null);
  const first = firstCheckIn(guessed, morning);
  assert.deepEqual([first.zone, first.guess], [IL, true]);
});

test('the check-in that starts by itself waits two days, and only goes where it is welcome', async () => {
  const dana = { phone_number: '+972500000000' };
  const first = firstCheckIn(dana, new Date('2026-12-21T10:00:00Z'));
  const on = (day) => nudgeDay(first, '2026-12-21', new Date(`${day}T18:10:00Z`));
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23'].map(on), [null, null, '2026-12-23']);
  // Several zones: a guess, so a time they choose later still asks which one. None: not at all.
  assert.equal(firstCheckIn({ phone_number: '+12125550100' }).guess, true);
  assert.equal(sureZone({ phone_number: '+12125550100', reading_nudge: firstCheckIn({ phone_number: '+12125550100' }) }), null);
  assert.equal(firstCheckIn({ phone_number: '+99900000' }), null);
  const auto = { daily: true, auto: true };
  setUp({ nudge: auto });
  assert.equal((await run()).sent, 0); // email only
  tables.users[0].extra.alert_channel = 'both';
  assert.equal((await run()).sent, 1);
  setUp({ nudge: auto });
  tables.users[0].extra.alert_channel = 'both';
  tables.reading = [];
  assert.equal((await run()).sent, 0); // no book now
  setUp({ nudge: { off: true, zone: undefined, at: undefined } });
  assert.equal((await run()).sent, 0);
});

test('"Not today" keeps the check-ins going', async () => {
  let nudge = { at: 1200, zone, daily: true, missed: 1 };
  const entities = { User: { get: async () => ({ reading_nudge: nudge }), update: async (_id, d) => { nudge = d.reading_nudge; } } };
  assert.deepEqual(await handleAlertReply({ user: { id: 'u1' }, contact: { lang: 'en' }, text: 'Not today', payload: 'reading:later' }, { entities }), ["No problem! There's always tomorrow 🐛📖"]);
  assert.deepEqual([nudge.daily, nudge.missed], [true, 0]);
});

test('the button on the reminder stops it', async () => {
  const saved = [];
  const entities = { User: { update: async (id, d) => { saved.push([id, d]); } } };
  assert.deepEqual(await handleAlertReply({ user: { id: 'u1' }, contact: { lang: 'en' }, text: 'Stop reminders', payload: 'reading:stop' }, { entities }), ['OK, I won\'t ask about your reading any more. If you change your mind, text "check in with me".']);
  assert.deepEqual(saved, [['u1', { reading_nudge: { off: true } }]]);
});

test('the weekly summary goes once on Sunday, to those who said yes and read', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T16:05:00Z') }); // Sunday, 18:05 in Israel
  const week = (log, hoursAgo) => {
    setUp({ log });
    tables.users[0].extra.reading_week = { zone };
    tables.whatsapp_contacts[0].last_inbound_at = new Date(Date.now() - hoursAgo * 3600000).toISOString();
  };
  const go = async () => (await invokeFunction('sendReadingWeek', {})).data.sent;
  const log = [{ day: '2026-12-18', page: 40, from: 10 }, { day: '2026-12-20', page: 52, from: 40 }];
  week(log, 2);
  assert.deepEqual([await go(), await go(), sent.length], [1, 0, 1]);
  assert.equal(sent[0].Body, '📊 Your last 7 days: 42 pages · 2 days · 1 book');
  week(log, 30);
  assert.equal(await go(), 1);
  assert.deepEqual([sent[0].ContentSid, JSON.parse(sent[0].ContentVariables)], ['HX2', { 1: '42', 2: '2', 3: '1' }]);
  week([{ day: '2026-12-01', page: 40 }], 2);
  assert.equal(await go(), 0, 'no reading this week');
  week(log, 2);
  delete tables.users[0].extra.reading_week;
  assert.equal(await go(), 0, 'never asked for it');
  week(log, 2);
  t.mock.timers.setTime(new Date('2026-12-21T16:05:00Z').getTime());
  assert.equal(await go(), 0, 'Monday');
});
