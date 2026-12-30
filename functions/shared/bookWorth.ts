// About what all the books on Shelf cost new, in dollars, for the homepage and /tlv (Shimon, 30 December
// 2026: an estimate is fine, for all of Shelf). ISBNdb has a price for fewer than half of the books, so
// the others count as the average one. Rounded down to a thousand.
// With few people or few prices it's null: what one person's shelf is worth is private.
const PEOPLE = 5;
const PRICES = 50;

export function bookWorth(books) {
  const shared = books.filter((b) => !b.only_me);
  const prices = shared.map((b) => Number(b.list_price)).filter((p) => p > 0);
  if (prices.length < PRICES || new Set(shared.map((b) => b.owner_email).filter(Boolean)).size < PEOPLE) return null;
  const average = prices.reduce((sum, p) => sum + p, 0) / prices.length;
  return Math.floor((average * shared.length) / 1000) * 1000 || null;
}
