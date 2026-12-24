import { createClientFromRequest } from '../server/client.js';
import { personName } from "./shared/groups.ts";

// Public action for the receipt-confirmation page — the recipient has no Shelf
// account, so the long random token from their email is the credential.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { token } = await req.json();

    if (!token || typeof token !== 'string' || !token.trim()) {
      return Response.json({ error: 'Missing confirmation code.' }, { status: 400 });
    }

    const loans = await api.asServiceRole.entities.GuestLoan.filter({ confirm_token: token.trim() });
    const loan = loans[0];
    if (!loan) {
      return Response.json({ error: 'This confirmation link is not valid.' }, { status: 404 });
    }

    if (loan.recipient_confirmed_at) {
      return Response.json({ already_confirmed: true, confirmed: true });
    }

    const now = new Date().toISOString();
    await api.asServiceRole.entities.GuestLoan.update(loan.id, { recipient_confirmed_at: now });

    // Tell the lender their borrower confirmed receipt.
    if (loan.owner_email) {
      await api.asServiceRole.entities.Notification.create({
        recipient_email: loan.owner_email,
        type: 'loan_receipt_confirmed',
        title: 'Receipt confirmed',
        message: `${personName(loan.guest_name, loan.guest_email)} confirmed they received "${loan.book_title}".`,
        book_id: loan.book_id,
        book_title: loan.book_title,
        read: false,
      }).catch((e) => console.error('Failed to notify lender', e?.message));
    }

    return Response.json({ confirmed: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});