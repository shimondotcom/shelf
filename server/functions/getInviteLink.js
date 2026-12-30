// Generated from functions/getInviteLink.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { activeMembership, normEmail } from "../shared/groups.js";
import { canShareGroup, friendInvite, groupInvite } from "../shared/invites.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { group_id, reset } = await req.json();
    const entities = api.asServiceRole.entities;
    if (!group_id) return Response.json(await friendInvite(entities, user, { reset: reset === true }));
    const runsShelf = user.role === "admin";
    const membership = await activeMembership(api, group_id, normEmail(user.email));
    const group = (membership || runsShelf) && await entities.LendingGroup.get(group_id);
    if (!group || !(runsShelf || canShareGroup(group, membership))) {
      return Response.json({ error: "Only a group admin can invite people." }, { status: 403 });
    }
    if (!group.join_link_active) return Response.json({ error: "The join link is off." }, { status: 409 });
    return Response.json({
      ...await groupInvite(entities, group, user.locale),
      group: { name: group.name, photo_url: group.photo_url || null }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
