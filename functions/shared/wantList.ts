import { wants } from "./wants.ts";

// Putting a book on someone's "Want to read" list, or taking it off, for the website
// (functions/wantToRead.ts) and the page of books Dewey links to (bookPage.ts).
export const MOST_WANTS = 500;

// wishes: their whole list. more: extra fields to keep on the wish. -> the list afterwards, or null when it's full
export async function starBook(entities, email, wishes, book, more = {}) {
  const { BookWish } = entities;
  // found_at: they can see that this one is free, so there's nothing to tell them.
  // Without it, the daily job says when it is (sendWishAlerts).
  const found_at = book.status === "available" ? new Date().toISOString() : null;
  const hits = wishes.filter((w) => wants(w, book));
  if (hits.length) {
    await Promise.all(hits.map((w) => BookWish.update(w.id, { ...more, starred: true, found_at })));
    return wishes;
  }
  if (wishes.length >= MOST_WANTS) return null;
  const made = await BookWish.create({ user_email: email, book_id: book.id, title: String(book.title).slice(0, 200), author: String(book.author || "").slice(0, 200), ...more, found_at, starred: true });
  return [made, ...wishes];
}
