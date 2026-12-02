// Ported from base44/functions/joinWaitlist/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { book_id, name, email } = await req.json();
    if (!book_id || !email) {
      return Response.json({ error: "Missing required fields: book_id and email" }, { status: 400 });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const books = await base44.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    const existing = await base44.asServiceRole.entities.Waitlist.filter({ book_id });
    const already = existing.find((w) => (w.email || "").toLowerCase() === cleanEmail && !w.notified);
    if (already) {
      return Response.json({ success: true, alreadyOnList: true });
    }
    await base44.asServiceRole.entities.Waitlist.create({
      book_id,
      book_title: book.title,
      library_id: book.library_id,
      name: name ? String(name).trim() : null,
      email: cleanEmail,
      notified: false
    });
    return Response.json({ success: true, position: existing.filter((w) => !w.notified).length + 1 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
