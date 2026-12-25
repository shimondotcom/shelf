// Generated from functions/chargeDeposits.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { chargeDue, depositsEnabled } from "../shared/deposits.js";
import { onShabbat } from "../shared/shabbat.js";
var stdin_default = (async (req) => {
  try {
    if (!depositsEnabled()) return Response.json({ skipped: "Deposits are off" });
    const api = createClientFromRequest(req);
    const wait = async (d) => await onShabbat(api.asServiceRole.entities, d.borrower_email) || await onShabbat(api.asServiceRole.entities, d.lender_email);
    return Response.json({ results: await chargeDue(api, void 0, void 0, wait) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
