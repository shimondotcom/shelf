import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Public lookup for the receipt-confirmation page: the long random token from
// the email is the only credential, and we return just the fields the page shows.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { token } = await req.json();

    if (!token || typeof token !== 'string' || !token.trim()) {
      return Response.json({ error: 'Missing confirmation code.' }, { status: 400 });
    }

    const loans = await base44.asServiceRole.entities.GuestLoan.filter({ confirm_token: token.trim() });
    const loan = loans[0];
    if (!loan) {
      return Response.json({ error: 'This confirmation link is not valid.' }, { status: 404 });
    }

    return Response.json({
      loan: {
        id: loan.id,
        book_title: loan.book_title,
        book_author: loan.book_author || null,
        guest_name: loan.guest_name || null,
        owner_name: loan.owner_name || null,
        due_date: loan.due_date || null,
        status: loan.status || 'invited',
        recipient_confirmed_at: loan.recipient_confirmed_at || null,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});