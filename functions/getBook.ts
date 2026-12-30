import { createClientFromRequest } from '../server/client.js';
import { publicBook, publicLibrary } from "./shared/publicShelf.ts";
import { neighborName } from "./shared/nearby.ts";

// One book on someone else's shelf, or just the shelf, for signed-in people: the browser can
// only read its own books and libraries directly.
// { book_id } (an id or a sticker's code) | { library_id } -> { book, library }
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, library_id } = await req.json();
    const { Book, Library } = api.asServiceRole.entities;
    let book = null;
    if (book_id) {
      book = (await Book.filter({ qr_code_id: String(book_id) }, null, 1))[0] || (await Book.filter({ id: String(book_id) }, null, 1))[0];
      if (!book || book.status === 'personal') return Response.json({ book: null, library: null });
    }
    // The owner only shares nearby: this person may see the book, but not whose it is.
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
