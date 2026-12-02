// Ported from base44/functions/createBook/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json();
    const { bookData, allowDuplicate } = body;
    if (!bookData || !bookData.library_id || !bookData.title) {
      return Response.json({ error: "Missing required fields: library_id and title" }, { status: 400 });
    }
    const library = await base44.asServiceRole.entities.Library.filter({ id: bookData.library_id });
    const lib = library[0];
    if (!lib) {
      return Response.json({ error: "Library not found" }, { status: 404 });
    }
    const ownsLibrary = (lib.owner_email || "").toLowerCase() === (user.email || "").toLowerCase();
    if (!ownsLibrary && user.role !== "admin") {
      return Response.json({ error: "You do not have permission to add books to this library" }, { status: 403 });
    }
    if (bookData.isbn && !allowDuplicate) {
      const existing = await base44.asServiceRole.entities.Book.filter({
        library_id: bookData.library_id,
        isbn: bookData.isbn
      });
      if (existing.length > 0) {
        return Response.json(
          { error: "duplicate", duplicate: true, existingTitle: existing[0].title },
          { status: 409 }
        );
      }
    }
    const created = await base44.asServiceRole.entities.Book.create({
      ...bookData,
      owner_email: lib.owner_email || user.email,
      created_by: user.email,
      created_by_id: user.id
    });
    if (created.status === "available") {
      try {
        const ownerEmail = (lib.owner_email || user.email || "").toLowerCase();
        const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";
        const allConnections = await base44.asServiceRole.entities.Connection.filter({ status: "accepted" });
        const friendEmails = allConnections.filter((c) => c.requester_email?.toLowerCase() === ownerEmail || c.recipient_email?.toLowerCase() === ownerEmail).map((c) => c.requester_email?.toLowerCase() === ownerEmail ? c.recipient_email : c.requester_email).filter(Boolean);
        if (friendEmails.length > 0) {
          const shelfUsername = lib.owner_username || (lib.owner_email || "").split("@")[0];
          const shelfUrl = `${appUrl}/shelf/${shelfUsername}`;
          const payload = {
            sender_name: lib.owner_name || user.full_name || shelfUsername,
            sender_email: lib.owner_email || user.email,
            shelf_url: shelfUrl,
            title: created.title,
            author: created.author || "",
            cover_image: created.cover_image || ""
          };
          await base44.asServiceRole.entities.NotificationQueue.bulkCreate(
            friendEmails.map((email) => ({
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
