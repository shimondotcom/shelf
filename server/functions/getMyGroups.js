// Generated from functions/getMyGroups.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { household } from "../shared/household.js";
import { progress } from "../shared/groupGoal.js";
import { normEmail, groupSharedBooks } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const email = normEmail(user.email);
    const [memberships, invitations, requests] = await Promise.all([
      api.asServiceRole.entities.GroupMembership.filter({ user_email: email, status: "active" }),
      api.asServiceRole.entities.GroupInvitation.filter({ invited_email: email, status: "pending" }),
      api.asServiceRole.entities.GroupJoinRequest.filter({ requester_email: email, status: "pending" })
    ]);
    const mine = await household(api.asServiceRole.entities, email);
    const groups = (await Promise.all(memberships.map(async (membership) => {
      const [group, members, books, pendingRequests] = await Promise.all([
        api.asServiceRole.entities.LendingGroup.get(membership.group_id).catch(() => null),
        api.asServiceRole.entities.GroupMembership.filter({ group_id: membership.group_id, status: "active" }),
        groupSharedBooks(api, membership.group_id, { evenClosed: true }),
        membership.role === "admin" ? api.asServiceRole.entities.GroupJoinRequest.filter({ group_id: membership.group_id, status: "pending" }) : []
      ]);
      return group && {
        id: group.id,
        name: group.name,
        description: group.description || "",
        photo_url: group.photo_url || null,
        role: membership.role,
        city: group.city?.name || "",
        // people can find it (findGroups.ts)
        goal: progress(group, members.length),
        // null once it's open (groupGoal.ts)
        memberCount: members.length,
        bookCount: books.length,
        // Browse leaves these out, so the two counts differ.
        myBookCount: books.filter((b) => mine.includes(normEmail(b.owner_email))).length,
        pendingRequestCount: pendingRequests.length
      };
    }))).filter(Boolean);
    groups.sort((a, b) => a.name.localeCompare(b.name));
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
