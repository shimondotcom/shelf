import { createClientFromRequest } from '../server/client.js';
import { depositsEnabled } from './shared/deposits.ts';
import { cardView, finishProfileCard, removeCard, savedCard, startProfileCard, usualDeposits } from './shared/savedCards.ts';

// The person's own saved card for deposits, on the Profile page. Body: { action, session_id? }
//   get     -> { enabled, card: { brand, last4, exp_month, exp_year, auto } | null, usual }
//   start   -> { url } of the Stripe page that saves a card, or another one instead
//   finish  back from Stripe, the same answer as get
//   remove  the same, or 409 with in_use while a deposit still needs it
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!depositsEnabled()) return Response.json({ enabled: false, card: null });

    const { action = 'get', session_id } = await req.json().catch(() => ({}));
    const { entities } = api.asServiceRole;
    if (action === 'start') return Response.json({ url: await startProfileCard(api, user) });
    if (action === 'finish' && session_id) await finishProfileCard(api, session_id, user.email);
    if (action === 'remove') {
      const { in_use } = await removeCard(entities, user.email) as any;
      if (in_use) return Response.json({ error: 'A deposit still needs this card.', in_use }, { status: 409 });
    }
    return Response.json({ enabled: true, card: cardView(await savedCard(entities, user.email)), usual: usualDeposits() });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
