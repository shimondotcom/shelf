import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminStats, clearedAfter } from '../server/shared/adminStats.js';
import { summarize } from '../server/shared/deweyReport.js';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

const now = new Date('2026-12-25T10:00:00Z');
const at = (days) => new Date(now.getTime() - days * 86400000).toISOString();
const tables = (more) => ({
  users: [
    { id: 'u1', email: 'dana@example.com', full_name: 'Dana', created_date: at(100) },
    { id: 'u2', email: 'Omer@Example.com', full_name: 'Omer', created_date: at(2) },
    { id: 'u3', email: '972541234567@phone.shelf.is', full_name: '', created_date: at(9) },
  ],
  libraries: [{ id: 'l1', owner_email: 'dana@example.com', address: '12 Main St' }],
  books: [
    { id: 'b1', title: 'Dune', status: 'checked_out', library_id: 'l1', owner_email: 'dana@example.com', created_date: at(1) },
    { id: 'b2', title: 'Hidden Book', status: 'personal', only_me: true, library_id: 'l1', owner_email: 'dana@example.com', created_date: at(1) },
    { id: 'b3', title: 'Emma', status: 'checked_out', library_id: 'l1', owner_email: 'dana@example.com', borrower_email: 'omer@example.com', due_date: '2027-01-10', checked_out_date: '2026-12-01', created_date: at(60) },
  ],
  history: [
    { book_id: 'b1', book_title: 'Dune', library_id: 'l1', borrower_email: 'omer@example.com', status: 'out', due_date: '2026-12-20', created_date: at(3) },
    { book_id: 'b1', book_title: 'Dune', library_id: 'l1', borrower_email: 'dana@example.com', status: 'returned_on_time', returned_date: '2026-12-02', created_date: at(30) },
  ],
  connections: [{ requester_email: 'dana@example.com', recipient_email: 'omer@example.com', status: 'accepted', created_date: at(2) }],
  requests: [
    { book_title: 'Dune', requester_email: 'omer@example.com', owner_email: 'dana@example.com', status: 'pending', created_date: at(5) },
    { book_title: 'Emma', requester_email: 'omer@example.com', owner_email: 'dana@example.com', status: 'pending', created_date: at(0) },
  ],
  groups: [], memberships: [], joinRequests: [],
  events: [
    { user_email: 'dana@example.com', kind: 'suggestion', said: 'read to me', wanted: 'Audiobooks', created_date: at(1) },
    { user_email: 'dana@example.com', kind: 'unclear', said: 'hmm', created_date: at(20) },
  ],
  reading: [{ user_email: 'dana@example.com', title: 'Secret Read', page: 141, status: 'reading', read_at: at(1), created_date: at(1) }],
  links: [{ user_id: 'u3' }],
  subscriptions: [{ user_email: 'dana@example.com', status: 'active' }, { user_email: 'omer@example.com', status: 'canceled', stripe_subscription_id: 's' }],
  ...more,
});

test('counts the period, the one before it and the totals', () => {
  const s = adminStats(tables(), { days: 7, now });
  assert.deepEqual(s.period.people, { now: 1, before: 1 });
  assert.deepEqual(s.period.books, { now: 2, before: 0 });
  assert.deepEqual(s.period.active, { now: 2, before: 0 });
  assert.equal(s.chart.length, 7);
  assert.equal(s.chart.at(-1).day, '2026-12-25');
  assert.equal(s.chart.reduce((n, d) => n + d.books, 0), 2);
  assert.equal(adminStats(tables(), { days: 84, now }).chart.length, 12);
  assert.deepEqual(s.steps, { books: 1, connected: 2, loans: 2 });
  assert.deepEqual([s.totals.paying, s.totals.gifted, s.totals.whatsapp, s.totals.reading], [0, 1, 1, 1]);
});

test('finds loans without a record, late ones and requests nobody answered', () => {
  const { lending, attention } = adminStats(tables(), { now });
  assert.deepEqual(lending.out.map((l) => [l.title, l.overdue]), [['Dune', 5], ['Emma', 0]]);
  assert.deepEqual(lending.returned, [], "checking out your own book isn't a loan");
  assert.deepEqual([attention.requests.length, attention.overdue.length], [1, 1]);
  assert.equal(lending.waiting.length, 2);
});

test("Dewey's numbers are the ones in Monday's email", () => {
  const t = tables();
  assert.deepEqual(adminStats(t, { days: 7, now }).dewey, summarize(t.events.slice(0, 1)));
  assert.equal(adminStats(t, { days: 28, now }).dewey.unclear.length, 1);
});

test('keeps what the Privacy page keeps: pages, hidden books, addresses and phone numbers', () => {
  const s = adminStats(tables(), { days: 28, now });
  assert.doesNotMatch(JSON.stringify(s), /Secret Read|141|Hidden Book|Main St|phone\.shelf\.is|97254/);
  assert.doesNotMatch(JSON.stringify(s.dewey), /dana/i);
  assert.equal(s.people.find((p) => p.id === 'u3').name, 'Someone from WhatsApp');
});

test('works on an empty Shelf', () => {
  const s = adminStats(Object.fromEntries(Object.keys(tables()).map((k) => [k, []])), { now });
  assert.equal(s.totals.people, 0);
  assert.deepEqual([s.latest, s.growth], [[], []]);
});

test('a cleared thing stays away until something new happens', () => {
  const t = tables();
  t.requests.forEach((r, i) => { r.id = `r${i}`; });
  t.history[0].id = 'h1';
  const first = adminStats(t, { now }).attention;
  assert.deepEqual([first.requests, first.overdue], [['request:r0'], ['overdue:h1:2026-12-20']]);
  const cleared = clearedAfter(undefined, [...first.requests, ...first.overdue]);
  const after = adminStats(t, { now, cleared });
  assert.deepEqual([after.attention.requests, after.attention.overdue], [[], []]);
  assert.equal(after.lending.waiting.length, 2, 'the request itself is still there');

  t.requests.push({ id: 'r9', book_title: 'Circe', requester_email: 'omer@example.com', owner_email: 'dana@example.com', status: 'pending', created_date: at(4) });
  t.history[0].due_date = '2026-12-24';
  const later = adminStats(t, { now, cleared }).attention;
  assert.deepEqual([later.requests, later.overdue], [['request:r9'], ['overdue:h1:2026-12-24']]);
  assert.deepEqual(clearedAfter(cleared, first.requests, true), first.overdue);
});

test("Dewey's mistakes leave the list once they've been looked into", () => {
  const t = tables({ events: [
    { id: 'e1', user_email: 'dana@example.com', kind: 'complaint', said: "that's wrong", created_date: at(1), reviewed: { at: at(0), note: 'Now asks first' } },
    { id: 'e2', user_email: 'dana@example.com', kind: 'complaint', said: 'not helpful', created_date: at(20) },
  ] });
  const s = adminStats(t, { days: 28, now });
  assert.deepEqual(s.attention.feedback, ['feedback:e2']);
  assert.deepEqual(adminStats(t, { days: 7, now }).attention.feedback, ['feedback:e2'], 'an old one still counts');
  assert.deepEqual(s.mistakes, [
    { id: 'e1', said: "that's wrong", reviewed: true, note: 'Now asks first' },
    { id: 'e2', said: 'not helpful', reviewed: false, note: '' },
  ]);
});

test('growth runs from the first week to today, and ends on the totals', () => {
  const { growth, totals } = adminStats(tables(), { days: 7, now });
  assert.deepEqual(growth[0], { day: '2026-09-11', people: 0, books: 0 });
  assert.deepEqual(growth[1], { day: '2026-09-18', people: 1, books: 0 });
  assert.deepEqual(growth.at(-1), { day: '2026-12-25', people: totals.people, books: totals.books });
  assert.ok(growth.every((w, i) => !i || (w.people >= growth[i - 1].people && w.books >= growth[i - 1].books)));
});
