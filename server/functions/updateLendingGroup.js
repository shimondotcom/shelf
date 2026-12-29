// Generated from functions/updateLendingGroup.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin as service, createClientFromRequest } from "../client.js";
import { adminMembership, newToken, normEmail } from "../shared/groups.js";
import { setPublic } from "../shared/publicGroups.js";
import { userLang } from "../shared/emailLanguage.js";
import { deleteGroupPhoto, takeGroupPhoto } from "../shared/groupPhoto.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { group_id, name, description, photo_url, join_link_active, members_share, regenerate_link, city } = await req.json();
    if (!group_id) return Response.json({ error: "Missing group_id" }, { status: 400 });
    const admin = await adminMembership(api, group_id, normEmail(user.email));
    if (!admin) {
      return Response.json({ error: "Only a group admin can change these settings." }, { status: 403 });
    }
    if (city !== void 0) {
      const place = typeof city === "string" ? city.trim().slice(0, 100) : null;
      if (city !== null && !place) return Response.json({ error: "Which city is the group in?" }, { status: 400 });
      const r = await setPublic(api, await api.asServiceRole.entities.LendingGroup.get(group_id), user, place, userLang(user));
      if (r.error) return Response.json({ error: "We couldn't find that city." }, { status: 404 });
      return Response.json({ city: r.city?.name || "", told: r.told || 0 });
    }
    const patch = {};
    if (typeof name === "string" && name.trim()) patch.name = name.trim();
    if (typeof description === "string") patch.description = description.trim();
    if (typeof join_link_active === "boolean") patch.join_link_active = join_link_active;
    if (typeof members_share === "boolean") patch.members_share = members_share;
    if (regenerate_link) {
      patch.join_token = newToken();
      patch.join_token_created_at = (/* @__PURE__ */ new Date()).toISOString();
      patch.join_link_active = true;
      patch.dewey_code = null;
    }
    const photos = service.storage.from("covers");
    const before = photo_url === void 0 ? null : await api.asServiceRole.entities.LendingGroup.get(group_id);
    if (before) {
      patch.photo_url = photo_url ? await takeGroupPhoto(photos, user, before, photo_url) : null;
      if (photo_url && !patch.photo_url) return Response.json({ error: "Invalid photo" }, { status: 400 });
    }
    if (Object.keys(patch).length === 0) {
      return Response.json({ error: "Nothing to update." }, { status: 400 });
    }
    const group = await api.asServiceRole.entities.LendingGroup.update(group_id, patch);
    if (before) await deleteGroupPhoto(photos, before);
    if (patch.name) {
      await api.asServiceRole.entities.GroupMembership.updateMany(
        { group_id, status: "active" },
        { $set: { group_name: patch.name } }
      );
      await api.asServiceRole.entities.GroupJoinRequest.updateMany(
        { group_id, status: "pending" },
        { $set: { group_name: patch.name } }
      );
      await api.asServiceRole.entities.GroupInvitation.updateMany(
        { group_id, status: "pending" },
        { $set: { group_name: patch.name } }
      );
    }
    return Response.json({ group: { id: group.id, name: group.name, photo_url: group.photo_url || null } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
