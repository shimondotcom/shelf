import { admin, createClientFromRequest } from '../server/client.js';
import { chargeDue, depositsEnabled } from './shared/deposits.ts';
import { BUCKET, forgetDamagePhotos } from './shared/damage.ts';
import { onShabbat } from "./shared/shabbat.ts";

// Daily: charge deposits the lender claimed and the borrower didn't answer in time, and delete photos nobody needs.
Deno.serve(async (req) => {
  try {
    if (!depositsEnabled()) return Response.json({ skipped: 'Deposits are off' });
    const api = createClientFromRequest(req);
    // Both sides are written to about a charge, so on Shabbat it waits for the next day.
    const wait = async (d) => await onShabbat(api.asServiceRole.entities, d.borrower_email) || await onShabbat(api.asServiceRole.entities, d.lender_email);
    const forgotten = await forgetDamagePhotos(api.asServiceRole.entities, admin.storage.from(BUCKET)).catch((e) => { console.error('forgetDamagePhotos', e.message); return 0; });
    return Response.json({ forgotten, results: await chargeDue(api, undefined, undefined, wait) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
