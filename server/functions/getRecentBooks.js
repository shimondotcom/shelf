// Generated from functions/getRecentBooks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const latest = (await api.asServiceRole.entities.Book.list("-created_date", 60)).filter((b) => b.title && b.status !== "personal");
    const titles = /* @__PURE__ */ new Set();
    const recentBooks = [...latest.filter((b) => b.cover_image), ...latest.filter((b) => !b.cover_image)].filter((b) => {
      const title = b.title.trim().toLowerCase();
      return !titles.has(title) && titles.add(title);
    }).slice(0, 16);
    const safeBooks = recentBooks.map((book) => ({
      id: book.id,
      title: book.title,
      author: book.author,
      cover_image: book.cover_image,
      status: book.status,
      created_date: book.created_date
    }));
    return Response.json({ books: safeBooks });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
