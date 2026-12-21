// Generated from functions/addSuggestedFriend.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const me = await api.auth.me();
    if (!me) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { user_id } = await req.json();
    if (!user_id) return Response.json({ error: "user_id is required." }, { status: 400 });
    const myEmail = (me.email || "").toLowerCase();
    const target = await api.asServiceRole.entities.User.get(user_id);
    if (!target || !target.email) {
      return Response.json({ error: "User not found." }, { status: 404 });
    }
    const targetEmail = (target.email || "").toLowerCase();
    if (targetEmail === myEmail) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }
    const all = await api.asServiceRole.entities.Connection.list("-created_date", 1e3);
    const exists = all.find((c) => {
      const r = (c.requester_email || "").toLowerCase();
      const p = (c.recipient_email || "").toLowerCase();
      return r === myEmail && p === targetEmail || r === targetEmail && p === myEmail;
    });
    if (exists) return Response.json({ connection: exists, alreadyExists: true });
    const connection = await api.asServiceRole.entities.Connection.create({
      requester_email: me.email,
      requester_name: me.full_name,
      recipient_email: target.email,
      recipient_name: target.full_name,
      status: "accepted"
    });
    return Response.json({ connection });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
