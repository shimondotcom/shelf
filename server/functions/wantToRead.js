// Generated from functions/wantToRead.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { wants } from "../shared/wants.js";
import { normEmail } from "../shared/groups.js";
const MAX = 500;
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { book_id, id, want } = await req.json();
    const { Book, BookWish } = api.asServiceRole.entities;
    const email = normEmail(user.email);
    let wishes = await BookWish.filter({ user_email: email }, "-created_date", MAX);
    if (book_id) {
      const [book] = await Book.filter({ id: String(book_id) }, null, 1);
      const hits = wishes.filter((w) => book ? wants(w, book) : w.book_id === String(book_id));
      if (want) {
        if (!book || book.status === "personal") return Response.json({ error: "Book not found" }, { status: 404 });
        const found_at = book.status === "available" ? (/* @__PURE__ */ new Date()).toISOString() : null;
        if (hits.length) {
          await Promise.all(hits.map((w) => BookWish.update(w.id, { starred: true, found_at })));
        } else {
          if (wishes.length >= MAX) return Response.json({ error: "Too many books" }, { status: 400 });
          const made = await BookWish.create({ user_email: email, book_id: book.id, title: String(book.title).slice(0, 200), author: String(book.author || "").slice(0, 200), found_at, starred: true });
          wishes = [made, ...wishes];
        }
      } else {
        await Promise.all(hits.map((w) => BookWish.delete(w.id)));
        wishes = wishes.filter((w) => !hits.includes(w));
      }
    } else if (id && want === false) {
      const wish = wishes.find((w) => w.id === id);
      if (wish) await BookWish.delete(wish.id);
      wishes = wishes.filter((w) => w !== wish);
    }
    return Response.json({ wishes: wishes.map((w) => ({ id: w.id, title: w.title, author: w.author || "", book_id: w.book_id || null })) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
