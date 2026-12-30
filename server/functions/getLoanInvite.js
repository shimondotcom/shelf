// Generated from functions/getLoanInvite.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail } from "../shared/groups.js";
import { runsBook } from "../shared/household.js";
import { userLang } from "../shared/emailLanguage.js";
import { loanInvite, withCode } from "../shared/loanLinks.js";
import { deweyEnabled } from "../shared/whatsapp.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!deweyEnabled()) return Response.json({ error: "WhatsApp is not available for this account." }, { status: 400 });
    const { book_id } = await req.json();
    const { entities } = api.asServiceRole;
    const [book] = await entities.Book.filter({ id: book_id || "" });
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    if (!await runsBook(entities, user, book)) return Response.json({ error: "Only the book owner can do this." }, { status: 403 });
    const loan = (await entities.GuestLoan.filter({ book_id: book.id }, "-created_date")).find((l) => !l.claimed_at && l.status !== "returned" && normEmail(l.guest_email) === normEmail(book.borrower_email));
    if (book.status !== "checked_out" || !loan) return Response.json({ error: "Loan not found" }, { status: 404 });
    return Response.json(loanInvite(await withCode(entities, loan), user.agent_state?.lang || userLang(user)));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
