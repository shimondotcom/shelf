// Generated from functions/createBook.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, publicName } from "../shared/groups.js";
import { isBlankCover } from "../shared/blankCover.js";
import { shelfBooks } from "../shared/household.js";
import { homeShelf } from "../shared/homeShelf.js";
import { readersOf } from "../shared/newBooks.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json();
    const { bookData, allowDuplicate, notifyFriends = true } = body;
    if (!bookData || !bookData.title) {
      return Response.json({ error: "Missing required field: title" }, { status: 400 });
    }
    const lib = bookData.library_id ? (await api.asServiceRole.entities.Library.filter({ id: bookData.library_id }))[0] : await homeShelf(api.asServiceRole.entities, user);
    if (!lib) {
      return Response.json({ error: "Library not found" }, { status: 404 });
    }
    const ownsLibrary = (lib.owner_email || "").toLowerCase() === (user.email || "").toLowerCase();
    if (!ownsLibrary && user.role !== "admin") {
      return Response.json({ error: "You do not have permission to add books to this library" }, { status: 403 });
    }
    if (bookData.isbn && !allowDuplicate) {
      const existing = (await shelfBooks(api.asServiceRole.entities, ownsLibrary ? user : { email: lib.owner_email }, { isbn: bookData.isbn })).filter((b) => b.library_id === lib.id || normEmail(b.owner_email) !== normEmail(lib.owner_email));
      if (existing.length > 0) {
        return Response.json(
          { error: "duplicate", duplicate: true, existingTitle: existing[0].title },
          { status: 409 }
        );
      }
    }
    const { id: _id, borrower_email: _be, borrower_name: _bn, due_date: _dd, checked_out_date: _cd, lent_by_email: _lb, read_by_email: _rb, ...details } = bookData;
    if (await isBlankCover(details.cover_image)) details.cover_image = void 0;
    const created = await api.asServiceRole.entities.Book.create({
      ...details,
      library_id: lib.id,
      status: bookData.status === "personal" ? "personal" : "available",
      owner_email: lib.owner_email || user.email,
      created_by: user.email,
      created_by_id: user.id
    });
    if (created.status === "available" && notifyFriends !== false) {
      try {
        const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
        const readers = await readersOf(api.asServiceRole.entities, lib.owner_email || user.email);
        if (readers.length > 0) {
          const shelfUrl = lib.owner_username ? `${appUrl}/shelf/${lib.owner_username}` : `${appUrl}/dashboard?tab=browse`;
          const payload = {
            sender_name: publicName(lib.owner_name || user.full_name, ""),
            sender_email: lib.owner_email || user.email,
            shelf_url: shelfUrl,
            book_id: created.id,
            title: created.title,
            author: created.author || "",
            cover_image: created.cover_image || ""
          };
          await api.asServiceRole.entities.NotificationQueue.bulkCreate(
            readers.map((email) => ({
              recipient_email: email,
              category: "digestible",
              event_type: "new_book_added",
              payload,
              status: "pending"
            }))
          );
        }
      } catch (err) {
        console.error("Failed to queue new-book notifications:", err.message);
      }
    }
    return Response.json({ book: created });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
