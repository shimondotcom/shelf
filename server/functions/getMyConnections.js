// Generated from functions/getMyConnections.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = user.email.toLowerCase();
    const allConnections = await api.asServiceRole.entities.Connection.list("-created_date", 500);
    const myConnections = allConnections.filter(
      (c) => c.requester_email?.toLowerCase() === userEmail || c.recipient_email?.toLowerCase() === userEmail
    );
    return Response.json({ connections: myConnections });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
