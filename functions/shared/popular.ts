// The books borrowed most on Shelf ("what's the most popular book?"), for anyone who asks.
// Everyone can hear these titles, not only the owner's friends, so a book counts only once two
// different people have borrowed it, and nothing says whose it is or who they were (the Privacy
// page says so). Hidden books, and ones no longer on a shelf, are left out.
import { normEmail } from "./groups.ts";

const PEOPLE = 2;
const plain = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
// Copies of one book on several shelves count together.
const same = (b) => `${plain(String(b.title).split(":")[0])}|${plain(b.author).split(" ").at(-1)}`;

// -> { loans, books: [{ title, author, people }] }, most borrowed first.
export function countBorrowed(loans, books, most = 3) {
  const byId = new Map(books.map((b) => [b.id, b]));
  const found = new Map();
  let counted = 0;
  for (const l of loans) {
    const book = byId.get(l.book_id);
    const who = normEmail(l.borrower_email);
    if (!who || who === normEmail(book?.owner_email)) continue; // taking out your own book isn't borrowing
    counted += 1;
    if (!book?.title || book.only_me) continue;
    const entry = found.get(same(book)) || { title: book.title, author: book.author || "", who: new Set() };
    entry.who.add(who);
    found.set(same(book), entry);
  }
  return {
    loans: counted,
    books: [...found.values()].filter((b) => b.who.size >= PEOPLE)
      .sort((a, b) => b.who.size - a.who.size || a.title.localeCompare(b.title))
      .slice(0, most).map(({ title, author, who }) => ({ title, author, people: who.size })),
  };
}

export async function mostBorrowed(entities) {
  const loans = await entities.LendingHistory.filter({}, "-created_date", 5000);
  const ids = [...new Set(loans.map((l) => l.book_id).filter(Boolean))];
  const batches = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  const books = (await Promise.all(batches.map((batch) => entities.Book.filter({ id: { $in: batch } })))).flat();
  return countBorrowed(loans, books);
}
