// Ported from base44/functions/respondGroupJoinRequest/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { adminMembership, normEmail, upsertActiveMember } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { request_id, action } = await req.json();
    if (!request_id || !["approve", "decline"].includes(action)) {
      return Response.json({ error: "Missing or invalid request_id / action." }, { status: 400 });
    }
    const joinRequest = await base44.asServiceRole.entities.GroupJoinRequest.get(request_id).catch(() => null);
    if (!joinRequest) return Response.json({ error: "Request not found." }, { status: 404 });
    const email = normEmail(user.email);
    const admin = await adminMembership(base44, joinRequest.group_id, email);
    if (!admin) {
      return Response.json({ error: "Only a group admin can respond to join requests." }, { status: 403 });
    }
    if (joinRequest.status !== "pending") {
      return Response.json({ error: "This request has already been handled." }, { status: 409 });
    }
    if (action === "approve") {
      const group = await base44.asServiceRole.entities.LendingGroup.get(joinRequest.group_id).catch(() => null);
      if (!group) return Response.json({ error: "Group not found." }, { status: 404 });
      await upsertActiveMember(base44, {
        group,
        email: joinRequest.requester_email,
        name: joinRequest.requester_name,
        role: "member",
        joinMethod: "link",
        invitedBy: email
      });
    }
    const updated = await base44.asServiceRole.entities.GroupJoinRequest.update(request_id, {
      status: action === "approve" ? "approved" : "declined",
      decided_by_email: email,
      decided_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    return Response.json({ request: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
