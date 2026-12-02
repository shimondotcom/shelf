// Ported from base44/functions/updateGroupMember/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { adminCount, adminMembership, normEmail } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { membership_id, action } = await req.json();
    if (!membership_id || !["promote", "demote", "remove"].includes(action)) {
      return Response.json({ error: "Missing or invalid membership_id / action." }, { status: 400 });
    }
    const membership = await base44.asServiceRole.entities.GroupMembership.get(membership_id).catch(() => null);
    if (!membership || membership.status !== "active") {
      return Response.json({ error: "Member not found." }, { status: 404 });
    }
    const email = normEmail(user.email);
    const admin = await adminMembership(base44, membership.group_id, email);
    if (!admin) {
      return Response.json({ error: "Only a group admin can manage members." }, { status: 403 });
    }
    const isTargetAdmin = membership.role === "admin";
    if (isTargetAdmin && action !== "promote") {
      const admins = await adminCount(base44, membership.group_id);
      if (admins <= 1) {
        return Response.json(
          { error: "A group needs at least one admin \u2014 make someone else an admin first." },
          { status: 409 }
        );
      }
    }
    const patch = action === "promote" ? { role: "admin" } : action === "demote" ? { role: "member" } : { status: "removed" };
    const updated = await base44.asServiceRole.entities.GroupMembership.update(membership_id, patch);
    return Response.json({ membership: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
