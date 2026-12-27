// Generated from functions/getBorrowedBooks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { publicName } from "../shared/groups.js";
import { borrowedBook } from "../shared/publicShelf.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const books = await api.asServiceRole.entities.Book.filter({
      status: "checked_out",
      borrower_email: user.email
    });
    const libraryIds = [...new Set(books.map((b) => b.library_id).filter(Boolean))];
    const libraries = {};
    for (const id of libraryIds) {
      const lib = await api.asServiceRole.entities.Library.get(id).catch(() => null);
      if (lib) libraries[id] = { name: lib.name, owner_name: lib.owner_name };
    }
    const enriched = books.map((b) => ({
      ...borrowedBook(b, user),
      library_name: libraries[b.library_id]?.name || null,
      owner_name: publicName(b.owner_name || libraries[b.library_id]?.owner_name, null)
    }));
    return Response.json({ books: enriched });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
