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
const stubs = {
  profile: { full_name: 'Noa Levi', email: 'noa@example.com' },
  'nearbyShelves:map': { circles, share: true, area: 'Neve Tzedek, Tel Aviv-Yafo', at: { lat: 32.0625, lng: 34.7695 } },
  'nearbyShelves:books': { books: circles[0].shelves.flatMap((s, i) => shelf(s.who, i, s.books)) },
};
writeFileSync(new URL('../ShelfUITests/stubs.json', import.meta.url), `${JSON.stringify(stubs)}\n`);
