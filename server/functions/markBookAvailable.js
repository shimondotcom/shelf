// Ported from base44/functions/markBookAvailable/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { bookId } = await req.json();
    if (!bookId) return Response.json({ error: "bookId is required" }, { status: 400 });
    const book = await base44.asServiceRole.entities.Book.get(bookId);
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    const isOwner = (book.owner_email || "").toLowerCase() === (user.email || "").toLowerCase();
    if (!isOwner) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (book.status !== "personal") {
      return Response.json({ success: true, alreadyAvailable: book.status === "available", title: book.title, status: book.status });
    }
    await base44.asServiceRole.entities.Book.update(bookId, {
      status: "available",
      status_updated_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    return Response.json({ success: true, title: book.title, status: "available" });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
