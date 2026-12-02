// Ported from base44/functions/inviteToGroup/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import {
  activeMembership,
  adminMembership,
  newToken,
  normEmail,
  sendGroupInviteEmail
} from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { group_id, email: inviteEmail, name } = await req.json();
    if (!group_id) return Response.json({ error: "Missing group_id" }, { status: 400 });
    const email = normEmail(user.email);
    const admin = await adminMembership(base44, group_id, email);
    if (!admin) {
      return Response.json({ error: "Only a group admin can invite people." }, { status: 403 });
    }
    const target = normEmail(inviteEmail);
    if (!target || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) {
      return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const group = await base44.asServiceRole.entities.LendingGroup.get(group_id).catch(() => null);
    if (!group) return Response.json({ error: "Group not found." }, { status: 404 });
    if (await activeMembership(base44, group_id, target)) {
      return Response.json({ error: "They are already a member of this group." }, { status: 409 });
    }
    let invitation = (await base44.asServiceRole.entities.GroupInvitation.filter({
      group_id,
      invited_email: target,
      status: "pending"
    }))[0] || null;
    if (!invitation) {
      invitation = await base44.asServiceRole.entities.GroupInvitation.create({
        group_id,
        group_name: group.name,
        invited_email: target,
        invited_name: (name || "").trim(),
        invited_by_email: email,
        invited_by_name: user.full_name || email,
        token: newToken(),
        status: "pending"
      });
    }
    await sendGroupInviteEmail({
      to: target,
      groupName: group.name,
      inviterName: user.full_name || email,
      token: invitation.token
    }).catch((e) => console.error("Group invite email failed", e?.message));
    return Response.json({ invitation });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
