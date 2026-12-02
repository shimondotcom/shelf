// Ported from base44/functions/markGuestLoanHandedOver/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { guest_loan_id } = await req.json();
    if (!guest_loan_id) {
      return Response.json({ error: "Missing required field: guest_loan_id" }, { status: 400 });
    }
    const loans = await base44.asServiceRole.entities.GuestLoan.filter({ id: guest_loan_id });
    const loan = loans[0];
    if (!loan) return Response.json({ error: "Loan not found" }, { status: 404 });
    if ((loan.owner_email || "").toLowerCase() !== (user.email || "").toLowerCase() && user.role !== "admin") {
      return Response.json({ error: "Only the lender can update this loan." }, { status: 403 });
    }
    const updated = await base44.asServiceRole.entities.GuestLoan.update(loan.id, {
      status: "handed_over",
      handed_over_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    return Response.json({ loan: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
