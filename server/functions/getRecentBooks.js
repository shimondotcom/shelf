// Ported from base44/functions/getRecentBooks/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const recentBooks = await base44.asServiceRole.entities.Book.list("-created_date", 6);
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
