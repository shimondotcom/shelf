// Generated from functions/markBookAvailable.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { runsBook } from "../shared/household.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { bookId } = await req.json();
    if (!bookId) return Response.json({ error: "bookId is required" }, { status: 400 });
    const book = await api.asServiceRole.entities.Book.get(bookId);
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    if (!await runsBook(api.asServiceRole.entities, user, book)) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (book.status !== "personal") {
      return Response.json({ success: true, alreadyAvailable: book.status === "available", title: book.title, status: book.status });
    }
    await api.asServiceRole.entities.Book.update(bookId, {
      status: "available",
      only_me: false,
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
