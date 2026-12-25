import { createClientFromRequest } from '../server/client.js';
import { chargeDue, depositsEnabled } from './shared/deposits.ts';
import { onShabbat } from "./shared/shabbat.ts";

// Daily: charge deposits the lender claimed and the borrower didn't answer in time.
Deno.serve(async (req) => {
  try {
    if (!depositsEnabled()) return Response.json({ skipped: 'Deposits are off' });
    const api = createClientFromRequest(req);
    // Both sides are written to about a charge, so on Shabbat it waits for the next day.
    const wait = async (d) => await onShabbat(api.asServiceRole.entities, d.borrower_email) || await onShabbat(api.asServiceRole.entities, d.lender_email);
    return Response.json({ results: await chargeDue(api, undefined, undefined, wait) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
