// Generated from functions/getMyConnections.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = user.email.toLowerCase();
    const allConnections = await api.asServiceRole.entities.Connection.list("-created_date", 5e3);
    const myConnections = allConnections.filter(
      (c) => c.requester_email?.toLowerCase() === userEmail || c.recipient_email?.toLowerCase() === userEmail
    );
    const asked = (c) => c.requester_email?.toLowerCase() === userEmail && c.status !== "accepted";
    const shown = myConnections.filter((c) => c.status === "accepted" || c.status === "pending" || asked(c) && c.asked_by_email !== void 0).map((c) => asked(c) ? { ...c, status: "pending", updated_date: c.created_date, recipient_email: c.asked_by_email ? c.recipient_email : "" } : c);
    return Response.json({ connections: shown });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
