const PEOPLE = 5;
const PRICES = 50;
function bookWorth(books) {
  const shared = books.filter((b) => !b.only_me);
  const prices = shared.map((b) => Number(b.list_price)).filter((p) => p > 0);
  if (prices.length < PRICES || new Set(shared.map((b) => b.owner_email).filter(Boolean)).size < PEOPLE) return null;
  const average = prices.reduce((sum, p) => sum + p, 0) / prices.length;
  return Math.floor(average * shared.length / 1e3) * 1e3 || null;
}
export {
  bookWorth
};
