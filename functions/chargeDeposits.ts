import { createClientFromRequest } from '../server/client.js';
import { chargeDue, depositsEnabled } from './shared/deposits.ts';

// Daily: charge deposits the lender claimed and the borrower didn't answer in time.
Deno.serve(async (req) => {
  try {
    if (!depositsEnabled()) return Response.json({ skipped: 'Deposits are off' });
    return Response.json({ results: await chargeDue(createClientFromRequest(req)) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
