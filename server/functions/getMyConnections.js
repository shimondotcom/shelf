// Ported from base44/functions/getMyConnections/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = user.email.toLowerCase();
    const allConnections = await base44.asServiceRole.entities.Connection.list("-created_date", 500);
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
