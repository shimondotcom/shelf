import { createClientFromRequest } from '../server/client.js';
import { charge, claim, depositsEnabled, finishCard, reportReturned, startCard, stillOut, useSavedCard, view } from './shared/deposits.ts';

// One step on a deposit. Body: { deposit_id, action, session_id? }
//   borrower: start_card -> { url }, finish_card, use_saved_card, returned
//   lender:   cancel (lend without a deposit), claim (the book never came back)
//   admin:    charge or release, to settle a dispute or a failed charge
const WHO = {
  start_card: 'borrower', finish_card: 'borrower', use_saved_card: 'borrower', returned: 'borrower',
  cancel: 'lender', claim: 'lender', charge: 'admin', release: 'admin',
};

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!depositsEnabled()) return Response.json({ error: 'Deposits are not turned on here.' }, { status: 400 });

    const { deposit_id, action, session_id } = await req.json();
    const entities = api.asServiceRole.entities;
    const email = user.email.toLowerCase();
    const d = deposit_id ? await entities.Deposit.get(deposit_id).catch(() => null) : null;
    const roles = d ? [d.borrower_email === email && 'borrower', d.lender_email === email && 'lender', user.role === 'admin' && 'admin'].filter(Boolean) : [];
    if (!roles.length) return Response.json({ error: 'Deposit not found.' }, { status: 404 });
    if (!Object.hasOwn(WHO, action) || !roles.includes(WHO[action])) {
      return Response.json({ error: 'You can\'t do that with this deposit.' }, { status: 403 });
    }

    const book = await entities.Book.get(d.book_id).catch(() => null);
    const moved = () => Response.json({ error: 'This deposit has already moved on. Refresh the page.' }, { status: 409 });
    let next = d;

    if (action === 'start_card') {
      if (d.status !== 'requested') return moved();
      return Response.json({ url: await startCard(api, d) });
    }
    if (action === 'finish_card') {
      if (d.status === 'requested' && session_id) {
        const done = await finishCard(api, session_id);
        if (done?.id === d.id) next = done;
      }
    }
    if (action === 'use_saved_card') {
      if (d.status !== 'requested') return moved();
      next = await useSavedCard(api, d);
      if (!next) return Response.json({ error: 'There is no saved card to use.' }, { status: 409 });
    }
    if (action === 'returned') {
      if (!['active', 'claimed'].includes(d.status) || !stillOut(d, book)) return moved();
      next = await reportReturned(api, d);
    }
    if (action === 'cancel') {
      if (!['requested', 'saved'].includes(d.status)) return moved();
      next = await entities.Deposit.update(d.id, { status: 'cancelled' });
    }
    if (action === 'claim') {
      const r = await claim(api, d, book);
      if (r.error) return Response.json({ error: r.error }, { status: r.status });
      next = r.deposit;
    }
    if (action === 'charge') {
      if (!['disputed', 'charge_failed'].includes(d.status)) return moved();
      next = await charge(api, d);
    }
    if (action === 'release') {
      if (!['active', 'claimed', 'disputed', 'charge_failed'].includes(d.status)) return moved();
      next = await entities.Deposit.update(d.id, { status: 'released' });
    }
    return Response.json({ deposit: view(next, email, book) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
