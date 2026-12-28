// Generated from functions/deleteBook.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail } from "../shared/groups.js";
import { waitingFor } from "../shared/handover.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { book_id, requests, check } = await req.json();
    if (!book_id) return Response.json({ error: "book_id is required" }, { status: 400 });
    const { entities } = api.asServiceRole;
    const [book] = await entities.Book.filter({ id: book_id });
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    if (normEmail(book.owner_email) !== normEmail(user.email)) return Response.json({ error: "Forbidden" }, { status: 403 });
    const waiting = await waitingFor(entities, user.email, [book_id]);
    const shown = Array.isArray(requests) ? requests : [];
    if (check || waiting.some((r) => !shown.includes(r.id))) {
      return Response.json({ deleted: false, waiting: waiting.map(({ id, name }) => ({ id, name })) });
    }
    for (const r of waiting) await api.functions.invoke("respondLendingRequest", { request_id: r.id, action: "reject" });
    await entities.Book.delete(book_id);
    return Response.json({ deleted: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: error.status || 500 });
  }
});
export {
  stdin_default as default
};
