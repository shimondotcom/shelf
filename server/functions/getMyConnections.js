// Generated from functions/getMyConnections.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, publicEmail } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = user.email.toLowerCase();
    const [allConnections, users] = await Promise.all([
      api.asServiceRole.entities.Connection.list("-created_date", 5e3),
      api.asServiceRole.entities.User.list(null, 5e3)
    ]);
    const accounts = new Set(users.map((u) => normEmail(u.email)));
    const myConnections = allConnections.filter(
      (c) => c.requester_email?.toLowerCase() === userEmail || c.recipient_email?.toLowerCase() === userEmail
    );
    const asked = (c) => c.requester_email?.toLowerCase() === userEmail && c.status !== "accepted";
    const notJoined = (c) => c.status === "accepted" && c.requester_email?.toLowerCase() === userEmail && !!publicEmail(c.recipient_email) && !accounts.has(normEmail(c.recipient_email));
    const shown = myConnections.filter((c) => c.status === "accepted" || c.status === "pending" || asked(c) && c.asked_by_email !== void 0).map((c) => asked(c) ? { ...c, status: "pending", updated_date: c.created_date, recipient_email: c.asked_by_email ? c.recipient_email : "" } : notJoined(c) ? { ...c, not_joined: true } : c);
    return Response.json({ connections: shown });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
