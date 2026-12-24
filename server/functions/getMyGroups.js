// Generated from functions/getMyGroups.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, groupSharedBooks } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const email = normEmail(user.email);
    const memberships = await api.asServiceRole.entities.GroupMembership.filter({
      user_email: email,
      status: "active"
    });
    const groups = [];
    for (const membership of memberships) {
      const group = await api.asServiceRole.entities.LendingGroup.get(membership.group_id).catch(() => null);
      if (!group) continue;
      const members = await api.asServiceRole.entities.GroupMembership.filter({
        group_id: group.id,
        status: "active"
      });
      const books = await groupSharedBooks(api, group.id);
      const pendingRequests = membership.role === "admin" ? await api.asServiceRole.entities.GroupJoinRequest.filter({ group_id: group.id, status: "pending" }) : [];
      groups.push({
        id: group.id,
        name: group.name,
        description: group.description || "",
        photo_url: group.photo_url || null,
        role: membership.role,
        memberCount: members.length,
        bookCount: books.length,
        pendingRequestCount: pendingRequests.length
      });
    }
    groups.sort((a, b) => a.name.localeCompare(b.name));
    const invitations = await api.asServiceRole.entities.GroupInvitation.filter({
      invited_email: email,
      status: "pending"
    });
    const requests = await api.asServiceRole.entities.GroupJoinRequest.filter({
      requester_email: email,
      status: "pending"
    });
    return Response.json({
      groups,
      invitations: invitations.map((i) => ({
        id: i.id,
        group_id: i.group_id,
        group_name: i.group_name,
        token: i.token,
        invited_by_name: i.invited_by_name || ""
      })),
      requests: requests.map((r) => ({
        id: r.id,
        group_id: r.group_id,
        group_name: r.group_name
      }))
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
