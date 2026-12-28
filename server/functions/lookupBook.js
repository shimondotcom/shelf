// Generated from functions/lookupBook.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { isBlankCover } from "../shared/blankCover.js";
import { mapBook, searchBooks, bookByIsbn } from "../shared/isbndb.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json();
    const { isbn, title, author } = body;
    const apiKey = Deno.env.get("ISBN_DB_API_KEY");
    if (isbn) {
      const cleanIsbn = isbn.replace(/[^0-9Xx]/g, "");
      let book;
      try {
        book = await bookByIsbn(apiKey, cleanIsbn);
      } catch (e) {
        return Response.json({ error: e.message }, { status: 502 });
      }
      if (!book) return Response.json({ found: false });
      const found = mapBook(book);
      if (await isBlankCover(found.cover_image)) found.cover_image = "";
      return Response.json({ found: true, ...found });
    }
    if (title) {
      const books = await searchBooks(apiKey, `${title} ${author || ""}`.trim());
      if (books.length === 0) return Response.json({ found: false });
      const blank = await Promise.all(books.map((b) => isBlankCover(b.image)));
      books.forEach((b, i) => {
        if (blank[i]) b.image = "";
      });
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
