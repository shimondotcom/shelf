// Ported from base44/functions/getBorrowedBooks/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const books = await base44.asServiceRole.entities.Book.filter({
      status: "checked_out",
      borrower_email: user.email
    });
    const libraryIds = [...new Set(books.map((b) => b.library_id).filter(Boolean))];
    const libraries = {};
    for (const id of libraryIds) {
      const lib = await base44.asServiceRole.entities.Library.get(id).catch(() => null);
      if (lib) libraries[id] = { name: lib.name, owner_name: lib.owner_name, owner_email: lib.owner_email };
    }
    const enriched = books.map((b) => ({
      ...b,
      library_name: libraries[b.library_id]?.name || null,
      owner_name: b.owner_name || libraries[b.library_id]?.owner_name || null
    }));
    return Response.json({ books: enriched });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
