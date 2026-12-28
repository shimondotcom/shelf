import { normEmail } from "./groups.js";
const PEOPLE = 2;
const plain = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const same = (b) => `${plain(String(b.title).split(":")[0])}|${plain(b.author).split(" ").at(-1)}`;
function countBorrowed(loans, books, most = 3) {
  const byId = new Map(books.map((b) => [b.id, b]));
  const found = /* @__PURE__ */ new Map();
  let counted = 0;
  for (const l of loans) {
    const book = byId.get(l.book_id);
    const who = normEmail(l.borrower_email);
    if (!who || who === normEmail(book?.owner_email)) continue;
    counted += 1;
    if (!book?.title || book.only_me) continue;
    const entry = found.get(same(book)) || { title: book.title, author: book.author || "", who: /* @__PURE__ */ new Set() };
    entry.who.add(who);
    found.set(same(book), entry);
  }
  return {
    loans: counted,
    books: [...found.values()].filter((b) => b.who.size >= PEOPLE).sort((a, b) => b.who.size - a.who.size || a.title.localeCompare(b.title)).slice(0, most).map(({ title, author, who }) => ({ title, author, people: who.size }))
  };
}
async function mostBorrowed(entities) {
  const loans = await entities.LendingHistory.filter({}, "-created_date", 5e3);
  const ids = [...new Set(loans.map((l) => l.book_id).filter(Boolean))];
  const batches = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  const books = (await Promise.all(batches.map((batch) => entities.Book.filter({ id: { $in: batch } })))).flat();
  return countBorrowed(loans, books);
}
export {
  countBorrowed,
  mostBorrowed
};
