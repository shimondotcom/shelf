import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

await import('../server/client.js');
const { pastLoans, rateBook, borrowerOfLoan } = await import('../server/shared/history.js');

const matches = (row, q) => Object.entries(q).every(([k, v]) =>
  '$in' in v ? v.$in.includes(row[k]) : (row[k] || '').toLowerCase().includes(v.$regex));
const table = (rows = []) => ({
  rows,
  filter: async (q) => rows.filter((r) => matches(r, q)),
  get: async (id) => { const r = rows.find((x) => x.id === id); if (!r) throw new Error('not found'); return r; },
  update: async (id, d) => Object.assign(rows.find((r) => r.id === id), d),
});

const loan = (id, library_id, borrower_email, more) => ({
  id, library_id, borrower_email, book_id: `book-${id}`, book_title: id, status: 'returned_on_time', returned_date: '2026-12-01', ...more,
});
const world = () => ({
  Library: table([
    { id: 'dana', owner_email: 'dana@example.com', owner_name: 'Dana' },
    { id: 'sam', owner_email: 'Sam@example.com', owner_name: 'Sam' },
  ]),
  Book: table([{ id: 'book-lent', author: 'A. Author', cover_image: 'https://x/c.jpg' }, { id: 'book-borrowed' }]),
  LendingHistory: table([
    loan('lent', 'sam', 'dana@example.com', { borrower_name: 'Dana' }),
    loan('borrowed', 'dana', 'SAM@example.com', { status: 'returned_late', days_overdue: 3, returned_date: '2026-12-10', book_rating: 4 }),
    loan('phone', 'sam', '972500000000@phone.shelf.is', { borrower_name: '972500000000@phone.shelf.is', returned_date: '2026-11-01' }),
    loan('still-out', 'dana', 'sam@example.com', { status: 'out', returned_date: null }),
    loan('own', 'sam', 'sam@example.com'),
    loan('lookalike', 'dana', 'notsam@example.com'),
    loan('others', 'dana', 'lee@example.com'),
  ]),
  Review: table([{ id: 'r1', lending_history_id: 'lent', rating: 5 }]),
});

test('history holds only your own returned loans, newest first', async () => {
  const loans = await pastLoans(world(), 'sam@example.com');
  assert.deepEqual(loans.map((l) => [l.id, l.role]), [['borrowed', 'borrower'], ['lent', 'lender'], ['phone', 'lender']]);
  const [borrowed, lent, phone] = loans;
  assert.equal(borrowed.person_name, 'Dana');
  assert.equal(borrowed.days_late, 3);
  assert.equal(borrowed.book_rating, 4);
  assert.equal(lent.borrower_rating, 5);
  assert.equal(lent.author, 'A. Author');
  assert.equal(phone.book_id, null, 'a deleted book has no page to link to');
});

test("a WhatsApp-only borrower's number never reaches the lender", async () => {
  assert.doesNotMatch(JSON.stringify(await pastLoans(world(), 'sam@example.com')), /97250/);
});

test('only the borrower rates the book, and only once it is back', async () => {
  const w = world();
  assert.equal((await rateBook(w, 'sam@example.com', 'lent', 5)).status, 404);
  assert.equal((await rateBook(w, 'sam@example.com', 'missing', 5)).status, 404);
  assert.equal((await rateBook(w, 'sam@example.com', 'still-out', 5)).status, 409);
  for (const bad of [0, 6, 2.5, '5', undefined]) assert.equal((await rateBook(w, 'sam@example.com', 'borrowed', bad)).status, 400);
  assert.deepEqual(await rateBook(w, 'sam@example.com', 'borrowed', 2), { book_rating: 2 });
  assert.equal((await pastLoans(w, 'dana@example.com')).find((l) => l.id === 'borrowed').book_rating, 2);
});

test('a lender can only name the borrower of their own returned loan', async () => {
  const w = world();
  assert.equal((await borrowerOfLoan(w, 'sam@example.com', 'lent')).borrower_email, 'dana@example.com');
  assert.equal(await borrowerOfLoan(w, 'sam@example.com', 'others'), null);
  assert.equal(await borrowerOfLoan(w, 'dana@example.com', 'still-out'), null);
  assert.equal(await borrowerOfLoan(w, 'sam@example.com', 'missing'), null);
});
