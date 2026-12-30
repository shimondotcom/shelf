// Generated from functions/getBook.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { publicBook, publicLibrary } from "../shared/publicShelf.js";
import { neighborName } from "../shared/nearby.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { book_id, library_id } = await req.json();
    const { Book, Library } = api.asServiceRole.entities;
    let book = null;
    if (book_id) {
      book = (await Book.filter({ qr_code_id: String(book_id) }, null, 1))[0] || (await Book.filter({ id: String(book_id) }, null, 1))[0];
      if (!book || book.status === "personal") return Response.json({ book: null, library: null });
    }
    if (book && book.qr_code_id !== String(book_id) && await neighborName(api.asServiceRole.entities, user, book.owner_email)) {
      return Response.json({ book: { ...publicBook(book), library_id: null }, library: null });
    }
    const id = book ? book.library_id : library_id;
    const library = id ? (await Library.filter({ id: String(id) }, null, 1))[0] : null;
    return Response.json({ book: book && publicBook(book), library: library ? publicLibrary(library) : null });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
