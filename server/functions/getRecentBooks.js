// Generated from functions/getRecentBooks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const recentBooks = await api.asServiceRole.entities.Book.list("-created_date", 6);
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
