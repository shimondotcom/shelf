// Ported from base44/functions/lookupBook/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { mapBook } from "../shared/isbndb.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json();
    const { isbn, title, author } = body;
    const apiKey = Deno.env.get("ISBN_DB_API_KEY");
    if (isbn) {
      const cleanIsbn = isbn.replace(/[^0-9Xx]/g, "");
      const res = await fetch(`https://api2.isbndb.com/book/${cleanIsbn}`, {
        headers: { "Authorization": apiKey, "Content-Type": "application/json" }
      });
      if (res.status === 404) return Response.json({ found: false });
      if (!res.ok) return Response.json({ error: `ISBNdb error: ${res.status}` }, { status: res.status });
      const data = await res.json();
      const book = data.book;
      if (!book) return Response.json({ found: false });
      return Response.json({ found: true, ...mapBook(book) });
    }
    if (title) {
      const query = encodeURIComponent(`${title} ${author || ""}`.trim());
      const res = await fetch(`https://api2.isbndb.com/books/${query}?page=1&pageSize=5`, {
        headers: { "Authorization": apiKey, "Content-Type": "application/json" }
      });
      if (!res.ok) return Response.json({ found: false });
      const data = await res.json();
      const books = data.books || [];
      if (books.length === 0) return Response.json({ found: false });
      const best = books.find((b) => b.image) || books[0];
      return Response.json({
        found: true,
        ...mapBook(best),
        // Include a few alternate matches so the UI can offer "did you mean" choices.
        matches: books.slice(0, 5).map(mapBook)
      });
    }
    return Response.json({ error: "isbn or title is required" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
