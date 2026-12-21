import { createClientFromRequest } from '../server/client.js';

// The lender records that the physical handoff happened. Kept separate from the
// recipient's own receipt confirmation.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { guest_loan_id } = await req.json();
    if (!guest_loan_id) {
      return Response.json({ error: 'Missing required field: guest_loan_id' }, { status: 400 });
    }

    const loans = await api.asServiceRole.entities.GuestLoan.filter({ id: guest_loan_id });
    const loan = loans[0];
    if (!loan) return Response.json({ error: 'Loan not found' }, { status: 404 });

    if ((loan.owner_email || '').toLowerCase() !== (user.email || '').toLowerCase() && user.role !== 'admin') {
      return Response.json({ error: 'Only the lender can update this loan.' }, { status: 403 });
    }

    const updated = await api.asServiceRole.entities.GuestLoan.update(loan.id, {
      status: 'handed_over',
      handed_over_at: new Date().toISOString(),
    });

    return Response.json({ loan: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});