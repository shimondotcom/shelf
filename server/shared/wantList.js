import { wants } from "./wants.js";
const MOST_WANTS = 500;
async function starBook(entities, email, wishes, book, more = {}) {
  const { BookWish } = entities;
  const found_at = book.status === "available" ? (/* @__PURE__ */ new Date()).toISOString() : null;
  const hits = wishes.filter((w) => wants(w, book));
  if (hits.length) {
    await Promise.all(hits.map((w) => BookWish.update(w.id, { ...more, starred: true, found_at })));
    return wishes;
  }
  if (wishes.length >= MOST_WANTS) return null;
  const made = await BookWish.create({ user_email: email, book_id: book.id, title: String(book.title).slice(0, 200), author: String(book.author || "").slice(0, 200), ...more, found_at, starred: true });
  return [made, ...wishes];
}
export {
  MOST_WANTS,
  starBook
};
