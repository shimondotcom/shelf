// Ported from base44/functions/removeConnection/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { connectionId } = await req.json();
    if (!connectionId) return Response.json({ error: "Missing connectionId" }, { status: 400 });
    const userEmail = user.email.toLowerCase();
    const conn = await base44.asServiceRole.entities.Connection.get(connectionId);
    if (!conn) return Response.json({ error: "Not found" }, { status: 404 });
    const isParticipant = conn.requester_email?.toLowerCase() === userEmail || conn.recipient_email?.toLowerCase() === userEmail;
    if (!isParticipant) return Response.json({ error: "Forbidden" }, { status: 403 });
    await base44.asServiceRole.entities.Connection.delete(connectionId);
    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
