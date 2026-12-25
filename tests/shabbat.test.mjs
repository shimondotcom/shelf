// No reminders on Shabbat: when it is, for whom, and what happens to a reminder kept back.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
delete process.env.TWILIO_ACCOUNT_SID;

const tables = {};
const emails = [];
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
  const body = init.body ? JSON.parse(init.body) : null;
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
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
const { isShabbat, canSendNow, JERUSALEM, ANYWHERE } = await import('../server/shared/shabbat.js');

const NEW_YORK = [40.7, -74];
const on = (place, at) => isShabbat([place], new Date(at));

test('Shabbat follows the sun: 40 minutes before sunset until three stars', () => {
  // Jerusalem, 25 December 2026: sunset 16:40, stars about 17:20 the next day.
  assert.equal(on(JERUSALEM, '2026-12-25T13:50Z'), false);
  assert.equal(on(JERUSALEM, '2026-12-25T14:05Z'), true);
  assert.equal(on(JERUSALEM, '2026-12-26T15:10Z'), true);
  assert.equal(on(JERUSALEM, '2026-12-26T15:35Z'), false);
  // Midsummer: sunset 19:47, stars about 20:30.
  assert.equal(on(JERUSALEM, '2026-06-26T15:55Z'), false);
  assert.equal(on(JERUSALEM, '2026-06-26T16:15Z'), true);
  assert.equal(on(JERUSALEM, '2026-06-27T17:15Z'), true);
  assert.equal(on(JERUSALEM, '2026-06-27T17:50Z'), false);
  // New York, 25 December: sunset 4:33 pm.
  assert.equal(on(NEW_YORK, '2026-12-25T20:40Z'), false);
  assert.equal(on(NEW_YORK, '2026-12-25T21:10Z'), true);
  assert.equal(on(NEW_YORK, '2026-12-26T22:10Z'), true);
  assert.equal(on(NEW_YORK, '2026-12-26T22:45Z'), false);
  // Sydney's Friday evening is still Friday morning in London.
  assert.equal(on([-33.9, 151.2], '2026-12-25T09:30Z'), true);
  for (const lat of [59.3, 69.6]) assert.equal(on([lat, 18], '2026-06-27T12:00Z'), true); // the sun hardly sets
});

test('someone we can\'t place waits until it is over everywhere, and nobody is written to at night', () => {
  assert.equal(isShabbat(ANYWHERE, new Date('2026-12-26T20:00Z')), true);
  assert.equal(isShabbat(ANYWHERE, new Date('2026-12-27T03:00Z')), false);
  assert.equal(canSendNow(ANYWHERE, new Date('2026-12-27T03:00Z')), false);
  assert.equal(canSendNow(ANYWHERE, new Date('2026-12-27T17:00Z')), true);
  assert.equal(canSendNow([JERUSALEM], new Date('2026-12-26T15:35Z')), true);
});

const at = async (time, job, payload = {}, ctx = undefined) => {
  mock.timers.enable({ apis: ['Date'], now: new Date(time) });
  const before = emails.length;
  try {
    const { data } = await invokeFunction(job, payload, ctx);
    return { data, to: emails.slice(before).map((e) => `${[e.to].flat()[0]}: ${e.subject}`) };
  } finally { mock.timers.reset(); }
};
const setUp = (due_date) => {
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, {
    users: [
      { id: 'u1', email: 'noa@example.com', full_name: 'Noa', phone_number: '+972541234567', extra: {} },
      { id: 'u2', email: 'sam@example.com', full_name: 'Sam', extra: {} },
      { id: 'u3', email: 'dana@example.com', full_name: 'Dana', extra: {} },
    ],
    libraries: [{ id: 'l', owner_email: 'dana@example.com', owner_name: 'Dana', extra: {} }],
    books: ['noa', 'sam'].map((n) => ({ id: n, title: `Book of ${n}`, library_id: 'l', owner_email: 'dana@example.com', status: 'checked_out', due_date, borrower_email: `${n}@example.com`, borrower_name: n, extra: {} })),
  });
};

test('a due date reminder is kept over Shabbat and sent once when it ends', async () => {
  setUp('2026-12-28');
  assert.deepEqual((await at('2026-12-26T06:00Z', 'sendDueSoonReminders')).to, []);
  assert.equal(tables.notification_queue.length, 2);
  assert.deepEqual((await at('2026-12-26T14:00Z', 'sendAfterShabbat')).to, []);
  // Israel first, with the usual words.
  assert.deepEqual((await at('2026-12-26T16:00Z', 'sendAfterShabbat')).to, ['noa@example.com: Reminder: "Book of noa" is due back in 48 hours']);
  assert.deepEqual((await at('2026-12-26T16:30Z', 'sendAfterShabbat')).to, []);
  // Somewhere unknown: on Sunday, when "in 48 hours" isn't true any more.
  const sunday = (await at('2026-12-27T17:00Z', 'sendAfterShabbat')).to;
  assert.equal(sunday.length, 1);
  assert.match(sunday[0], /^sam@example\.com: "Book of sam" is due back to Dana on .*December 28/);
  assert.doesNotMatch(emails.at(-1).html, /48 hours|2 days/);
});

test('a book returned during Shabbat isn\'t mentioned, and weekdays are as before', async () => {
  setUp('2026-12-28');
  await at('2026-12-26T06:00Z', 'sendDueSoonReminders');
  tables.books.forEach((b) => { b.status = 'available'; });
  assert.deepEqual((await at('2026-12-26T16:00Z', 'sendAfterShabbat')).to, []);
  setUp('2026-12-25');
  assert.equal((await at('2026-12-23T06:00Z', 'sendDueSoonReminders')).to.length, 2);
  assert.equal(tables.notification_queue?.length || 0, 0);
});

test('late, due today and 2 days late wait too, for the lender as well', async () => {
  for (const [job, due, borrowerOnly] of [['sendLateReminders', '2026-12-21'], ['sendLateReminders', '2026-12-29'], ['sendDueTodayReminders', '2026-12-26'], ['sendOverdueReminders', '2026-12-24', true]]) {
    setUp(due);
    assert.deepEqual((await at('2026-12-26T06:00Z', job)).to, [], job);
    assert.deepEqual((await at('2026-12-26T16:00Z', 'sendAfterShabbat')).to.map((x) => x.split(':')[0]), ['noa@example.com'], job);
    const sunday = (await at('2026-12-27T17:00Z', 'sendAfterShabbat')).to;
    if (job === 'sendDueTodayReminders') assert.deepEqual(sunday, []);
    else assert.equal(sunday.some((x) => x.startsWith('dana@')), !borrowerOnly, job);
    assert.ok(!sunday.some((x) => x.startsWith('noa@') || /in 3 days/.test(x)), job);
  }
});

test('the Send Reminder button waits as well, and says so', async () => {
  setUp('2026-12-28');
  const lender = { actorEmail: 'dana@example.com' };
  const press = () => at('2026-12-26T10:00Z', 'sendLoanReminder', { book_id: 'noa' }, lender);
  assert.equal((await press()).data.sent, 'later');
  assert.deepEqual((await press()).to, []);
  assert.equal((await at('2026-12-26T16:00Z', 'sendAfterShabbat')).to.length, 1);
});

test('unanswered requests are left for the next day', async () => {
  setUp('2026-12-28');
  tables.books[0].status = 'available';
  tables.lending_requests = [{ id: 'r', book_id: 'noa', book_title: 'Dune', owner_email: 'noa@example.com', requester_email: 'sam@example.com', requester_name: 'Sam', status: 'pending', created_date: '2026-12-20T09:00:00Z', extra: {} }];
  assert.deepEqual((await at('2026-12-26T09:00Z', 'sendRequestReminders')).to, []);
  assert.equal((await at('2026-12-27T09:00Z', 'sendRequestReminders')).to.length, 1);
});

test('where someone is comes from their area, then their phone', async () => {
  const { onShabbat, placesOf } = await import('../server/shared/shabbat.js');
  const { createClientFromRequest } = await import('../server/client.js');
  const { entities } = createClientFromRequest(new Request('http://x')).asServiceRole;
  setUp('2026-12-28');
  tables.users.push({ id: 'u4', email: '12125550100@phone.shelf.is', phone_number: '+12125550100', extra: {} });
  const on = (email, time) => onShabbat(entities, email, new Date(time));
  // Friday's early note to people without books (sendDeweyFirstBooks): Israel at 1 pm, America at the usual time.
  assert.deepEqual([await on('noa@example.com', '2026-12-25T11:00Z'), await on('noa@example.com', '2026-12-25T15:00Z')], [false, true]);
  // An American number may well be in Israel, so both count.
  const us = '12125550100@phone.shelf.is';
  assert.deepEqual([await on(us, '2026-12-25T13:00Z'), await on(us, '2026-12-25T15:00Z'), await on(us, '2026-12-26T20:00Z'), await on(us, '2026-12-27T06:00Z')], [false, true, true, false]);
  assert.equal(canSendNow(await placesOf(entities, us), new Date('2026-12-25T11:00Z')), false);
  // Whatever the number's country, there's an hour on Sunday when a kept reminder can go out.
  for (const code of [1, 20, 27, 30, 33, 34, 44, 52, 54, 55, 56, 57, 61, 64, 65, 86, 90, 91, 852, 972]) {
    tables.users.at(-1).phone_number = `+${code}2125550100`;
    const places = await placesOf(entities, us);
    assert.ok(Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(2026, 11, 27, 0, i * 30))).some((d) => canSendNow(places, d)), `+${code}`);
  }
  tables.libraries.push({ id: 'ny', owner_email: 'noa@example.com', address: 'Brooklyn', lat: 40.65, lng: -73.95, extra: {} });
  assert.equal(await on('noa@example.com', '2026-12-25T15:00Z'), false);
});

test('the major holidays count too, with the extra day outside Israel', () => {
  const noon = (place, day) => on(place, `${day}T${place === JERUSALEM ? '10' : '17'}:00Z`);
  // Rosh Hashanah, Yom Kippur, Sukkot, Shemini Atzeret 2027; Pesach and Shavuot 2027.
  for (const day of ['2027-10-02', '2027-10-03', '2027-10-11', '2027-10-16', '2027-10-23', '2027-04-22', '2027-04-28', '2027-06-11']) {
    assert.equal(noon(JERUSALEM, day), true, day);
    assert.equal(noon(NEW_YORK, day), true, day);
  }
  for (const day of ['2027-10-17', '2027-10-24', '2027-04-23', '2027-04-29']) {
    assert.equal(noon(JERUSALEM, day), false, day);
    assert.equal(noon(NEW_YORK, day), true, day);
  }
  // The days in between, Chanukah and Purim.
  for (const day of ['2027-10-19', '2027-04-26', '2027-12-27', '2027-03-23']) assert.equal(noon(NEW_YORK, day), false, day);
  // It starts the evening before, and runs on into Shabbat without a break.
  assert.equal(on(JERUSALEM, '2027-10-10T14:00Z'), false);
  assert.equal(on(JERUSALEM, '2027-10-10T15:00Z'), true);
  assert.equal(on(NEW_YORK, '2027-04-24T01:00Z'), true);
});

test('a holiday on a Monday holds the weekly report until it is over', async () => {
  setUp('2027-12-28');
  Object.assign(tables.users[0], { role: 'admin' });
  tables.dewey_events = [{ id: 'e', user_email: 'sam@example.com', kind: 'chat', text: 'hi', created_date: '2027-10-08T10:00:00Z', extra: {} }];
  assert.deepEqual((await at('2027-10-11T07:00Z', 'sendDeweyReport')).to, []);
  assert.deepEqual((await at('2027-10-11T14:00Z', 'sendAfterShabbat')).to, []);
  assert.equal((await at('2027-10-11T17:00Z', 'sendAfterShabbat')).to.length, 1);
});
