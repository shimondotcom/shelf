// Generated from functions/removeConnection.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { partnerOf } from "../shared/household.js";
import { stopSharing } from "../shared/sharing.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { connectionId } = await req.json();
    if (!connectionId) return Response.json({ error: "Missing connectionId" }, { status: 400 });
    const userEmail = user.email.toLowerCase();
    const conn = await api.asServiceRole.entities.Connection.get(connectionId);
    if (!conn) return Response.json({ error: "Not found" }, { status: 404 });
    const isParticipant = conn.requester_email?.toLowerCase() === userEmail || conn.recipient_email?.toLowerCase() === userEmail;
    if (!isParticipant) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (conn.status === "declined" && conn.requester_email?.toLowerCase() === userEmail) return Response.json({ success: true });
    const other = conn.requester_email?.toLowerCase() === userEmail ? conn.recipient_email : conn.requester_email;
    if (conn.status === "accepted" && other && await partnerOf(api.asServiceRole.entities, userEmail) === other.toLowerCase()) await stopSharing(api, user);
    await api.asServiceRole.entities.Connection.delete(connectionId);
    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
