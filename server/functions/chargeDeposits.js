// Generated from functions/chargeDeposits.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { chargeDue, depositsEnabled } from "../shared/deposits.js";
var stdin_default = (async (req) => {
  try {
    if (!depositsEnabled()) return Response.json({ skipped: "Deposits are off" });
    return Response.json({ results: await chargeDue(createClientFromRequest(req)) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
