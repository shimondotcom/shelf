// Writes ios/ShelfUITests/stubs.json: made-up neighbors and shelves for the screenshots, on real neighborhoods
// (their lines are © OpenStreetMap contributors, ODbL, like lib/neighborhoodList.js). Nobody in it exists.
import { writeFileSync } from 'node:fs';
import { neighborhoodList } from '../../lib/neighborhoodList.js';

const BOOKS = [
  ['Dune', 'Frank Herbert', '9780441172719'], ['Piranesi', 'Susanna Clarke', '9781635575637'], ['Circe', 'Madeline Miller', '9780316556347'],
  ['Educated', 'Tara Westover', '9780399590504'], ['The Overstory', 'Richard Powers', '9780393356687'], ['Klara and the Sun', 'Kazuo Ishiguro', '9780593318171'],
  ['Pride and Prejudice', 'Jane Austen', '9780141439518'], ['The Hobbit', 'J.R.R. Tolkien', '9780547928227'], ['Beloved', 'Toni Morrison', '9781400033416'],
  ['Middlemarch', 'George Eliot', ''], ['Jane Eyre', 'Charlotte Brontë', '9780141441146'], ['Walden', 'Henry David Thoreau', ''],
  ['חיי אהבה', 'צרויה שלו', ''], ['Sapiens', 'Yuval Noah Harari', '9780062316097'], ['The Great Gatsby', 'F. Scott Fitzgerald', '9780743273565'],
];
const AREAS = [
  ['w817274798', 'Florentin, Tel Aviv-Yafo', ['D.L.', 'N.B.', 'S.K.']], ['w803468682', 'Neve Tzedek, Tel Aviv-Yafo', ['M.R.']],
  ['w803468679', 'Kerem HaTeimanim, Tel Aviv-Yafo', ['A.G.', 'Y.C.']], ['r17399098', 'Lev HaIr, Tel Aviv-Yafo', ['T.S.', 'R.A.']],
  ['r17399097', 'Montefiore, Tel Aviv-Yafo', ['E.P.']],
];

const shelf = (who, at, n) => Array.from({ length: n }, (_, i) => {
  const [title, author, isbn] = BOOKS[(at * 4 + i) % BOOKS.length];
  return {
    id: `${who}${i}`, title, author, cover_image: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : null,
    description: null, status: (at + i) % 5 === 3 ? 'checked_out' : 'available', ownerName: who, deposit: '₪70', shelf: at,
  };
});
const circles = AREAS.map(([id, area, people], a) => {
  const { line } = neighborhoodList.find((n) => n.id === id);
  const shelves = people.map((who, i) => ({ who, books: 12 - 2 * i - a }));
  const middle = (i) => line.reduce((sum, p) => sum + p[i], 0) / line.length;
  return { id, area, lat: middle(1), lng: middle(0), radius: 350, line, shelves, books: shelves.reduce((n, s) => n + s.books, 0), mine: false };
});
const cover = (isbn) => (isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : null);
const day = (n) => `@day${n}@`; // that many days from today, filled in by the tests
const at = (n) => `${day(n)}T09:00:00+00:00`;
const mine = BOOKS.slice(0, 13).map(([title, author, isbn], i) => ({
  id: `own${i}`, created_date: at(i < 2 ? -1 : -60), library_id: 'lib', isbn: isbn || null, title, author, cover_image: cover(isbn),
  description: i === 0 ? 'A boy and his family are sent to rule a desert planet, the only place in the universe with the spice everyone wants.' : null,
  published_year: '2005', publisher: 'Example Press', pages: 320, language: 'en', edition: null, binding: 'Paperback',
  status: 'available', owner_email: 'noa@example.com', borrower_email: null, borrower_name: null, due_date: null, read_by_email: null, extra: {},
  ...(i === 4 && { status: 'personal' }),
  ...(i === 2 && { status: 'checked_out', borrower_email: 'dana@example.com', borrower_name: 'Dana Katz', due_date: day(-2) }),
  ...(i === 6 && { status: 'checked_out', borrower_email: 'guest-1@phone.shelf.is', borrower_name: 'Tal', due_date: day(17) }),
}));
const asked = [
  { id: 'ask1', created_date: at(-1), book_id: 'own1', book_title: 'Piranesi', status: 'pending', due_date: day(29), notes: null, requester_email: 'yoav@example.com', requester_name: 'Yoav Mizrahi', requester_phone: null, requester_phone_type: null, owner_email: 'noa@example.com', extra: { nearby: true } },
  { id: 'ask2', created_date: at(-3), book_id: 'own7', book_title: 'The Hobbit', status: 'approved', due_date: day(27), notes: null, requester_email: 'maya@example.com', requester_name: 'Maya Cohen', requester_phone: '+972 50 000 0000', requester_phone_type: 'whatsapp', owner_email: 'noa@example.com', extra: { handover: { how: 'meet', by: 'borrower', text: 'Sunday at 6, at the café on the corner', agreed: false } } },
];
const way = { id: 'way1', updated_date: at(-1), book_id: 'x1', book_title: 'The Night Circus', status: 'approved', owner_name: 'Dana Katz', handover: { how: 'pickup', by: 'lender', text: 'In the blue box next to the front door.', agreed: false }, handover_checks: null };
const reading = [
  { id: 'r1', book_id: 'own4', title: 'The Overstory', author: 'Richard Powers', cover_image: cover('9780393356687'), page: 210, pages: 502, percent: 42 },
  { id: 'r2', book_id: 'loan1', title: 'Normal People', author: 'Sally Rooney', cover_image: cover('9781984822178'), page: null, pages: null, percent: null },
];
const terms = { symbol: '₪', min: 20, max: 500, suggested: 70, damage: false };
// `_then`: what's different once it was called (Stubs in ShelfServer.swift).
const stubs = {
  'rows:libraries': [{ id: 'lib' }],
  'rows:books': mine,
  'rows:lending_requests': asked,
  'rows:lending_history': [],
  'rows:guest_loans': [{ book_id: 'own6', guest_email: 'guest-1@phone.shelf.is', status: 'invited', extra: {} }],
  'rows:connections': ['Dana Katz', 'Maya Cohen'].map((name) => ({ requester_email: 'noa@example.com', requester_name: 'Noa Levi', recipient_email: `${name.split(' ')[0].toLowerCase()}@example.com`, recipient_name: name })),
  getMyDeposits: { enabled: true, deposits: [], terms, known: { ask1: 'stranger', ask2: 'friend' } },
  getMyReading: { reading, streak: 4 },
  'updateReading:update': { _then: { getMyReading: { reading: [{ ...reading[0], page: 251, percent: 50 }, reading[1]], streak: 5 } } },
  getBorrowedBooks: { books: [{ id: 'loan1', title: 'Normal People', author: 'Sally Rooney', cover_image: cover('9781984822178'), due_date: day(3), owner_name: 'Maya Cohen', library_id: 'l2' }] },
  getMyRequests: { requests: [way] },
  getLendingHistory: { loans: [
    { id: 'p1', role: 'lender', book_title: 'Sapiens', author: 'Yuval Noah Harari', cover_image: cover('9780062316097'), person_name: 'Maya Cohen', returned_date: day(-20), days_late: 0, book_rating: 5, borrower_rating: null, lender_rating: 5 },
    { id: 'p2', role: 'borrower', book_title: 'Walden', author: 'Henry David Thoreau', cover_image: null, person_name: 'Dana Katz', returned_date: day(-40), days_late: 2, book_rating: null, borrower_rating: null, lender_rating: null },
  ] },
  'arrangeHandover:view': { photo_url: null, until: `${day(2)}T00:00:00.000Z` },
  'respondLendingRequest:approve': { status: 'approved', _then: { 'rows:lending_requests': [{ ...asked[0], status: 'approved' }, asked[1]] } },
  'deleteBook': { deleted: false, waiting: [{ id: 'ask1', name: 'Yoav Mizrahi' }] },
  lendBook: { invite: { message: "Hi Tal, here's the book I lent you, Dune. Tap this link and press send: https://shelf.is/join/LOAN-EXAMPLE", phone: '+972540000000' } },
  requestBook: { request: { id: 'new' }, _then: { getMyRequests: { requests: [{ id: 'new', updated_date: at(0), book_id: 'D.L.0', book_title: 'Dune', status: 'pending', owner_name: 'D.L.', handover: null, handover_checks: null }, way] } } },
  lookupBook: { found: true, title: 'Dune', author: 'Frank Herbert', isbn13: '9780441172719', cover_image: cover('9780441172719'), pages: 412, subjects: ['Fiction'] },
  scan: { total: 4, unreadable_count: 1, shelf: true, results: [
    { found: true, title: 'Educated', author: 'Tara Westover', isbn13: '9780399590504', cover_image: cover('9780399590504'), owned: true, query: {}, matches: [] },
    { found: true, title: 'Homegoing', author: 'Yaa Gyasi', isbn13: '9781101971062', cover_image: cover('9781101971062'), owned: false, query: {}, matches: [] },
    { found: false, owned: false, query: { title: 'The Secret', author: '' }, cover_image: '', matches: [{ title: 'The Secret History', author: 'Donna Tartt', isbn13: '9781400031702' }, { title: 'The Secret Garden', author: 'Frances Hodgson Burnett', isbn13: '9780142437056' }] },
  ] },
  createBook: { book: { id: 'made' } },
  profile: { full_name: 'Noa Levi', email: 'noa@example.com' },
  'nearbyShelves:map': { circles, share: true, area: 'Neve Tzedek, Tel Aviv-Yafo', at: { lat: 32.0625, lng: 34.7695 } },
  'nearbyShelves:books': { books: circles[0].shelves.flatMap((s, i) => shelf(s.who, i, s.books)) },
};
writeFileSync(new URL('../ShelfUITests/stubs.json', import.meta.url), `${JSON.stringify(stubs)}\n`);
