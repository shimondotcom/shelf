// Generated from functions/getMyRequests.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail } from "../shared/groups.js";
import { ownRequest } from "../shared/publicShelf.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const emails = [.../* @__PURE__ */ new Set([user.email, normEmail(user.email)])];
    const requests = await api.asServiceRole.entities.LendingRequest.filter({ requester_email: { $in: emails }, status: "approved" }, "-created_date", 50);
    return Response.json({ requests: requests.map(ownRequest) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
