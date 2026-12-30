// Generated from functions/chargeDeposits.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { chargeDue, depositsEnabled } from "../shared/deposits.js";
import { BUCKET, forgetDamagePhotos } from "../shared/damage.js";
import { onShabbat } from "../shared/shabbat.js";
var stdin_default = (async (req) => {
  try {
    if (!depositsEnabled()) return Response.json({ skipped: "Deposits are off" });
    const api = createClientFromRequest(req);
    const wait = async (d) => await onShabbat(api.asServiceRole.entities, d.borrower_email) || await onShabbat(api.asServiceRole.entities, d.lender_email);
    const forgotten = await forgetDamagePhotos(api.asServiceRole.entities, admin.storage.from(BUCKET)).catch((e) => {
      console.error("forgetDamagePhotos", e.message);
      return 0;
    });
    return Response.json({ forgotten, results: await chargeDue(api, void 0, void 0, wait) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
