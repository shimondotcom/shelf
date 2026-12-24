import { createClientFromRequest } from '../server/client.js';
import { adminMembership, newToken, normEmail } from "./shared/groups.ts";

// Admin-only group settings: rename, re-describe, and manage the join link.
// Regenerating the link invalidates the previous one immediately.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { group_id, name, description, join_link_active, regenerate_link } = await req.json();
    if (!group_id) return Response.json({ error: 'Missing group_id' }, { status: 400 });

    const admin = await adminMembership(api, group_id, normEmail(user.email));
    if (!admin) {
      return Response.json({ error: 'Only a group admin can change these settings.' }, { status: 403 });
    }

    const patch = {};
    if (typeof name === 'string' && name.trim()) patch.name = name.trim();
    if (typeof description === 'string') patch.description = description.trim();
    if (typeof join_link_active === 'boolean') patch.join_link_active = join_link_active;
    if (regenerate_link) {
      patch.join_token = newToken();
      patch.join_token_created_at = new Date().toISOString();
      patch.join_link_active = true;
      patch.dewey_code = null; // the WhatsApp link stops working too; a new one is made when next asked for
    }

    if (Object.keys(patch).length === 0) {
      return Response.json({ error: 'Nothing to update.' }, { status: 400 });
    }

    const group = await api.asServiceRole.entities.LendingGroup.update(group_id, patch);

    // Keep the denormalized group name readable everywhere it is shown.
    if (patch.name) {
      await api.asServiceRole.entities.GroupMembership.updateMany(
        { group_id, status: 'active' },
        { $set: { group_name: patch.name } },
      );
      await api.asServiceRole.entities.GroupJoinRequest.updateMany(
        { group_id, status: 'pending' },
        { $set: { group_name: patch.name } },
      );
      await api.asServiceRole.entities.GroupInvitation.updateMany(
        { group_id, status: 'pending' },
        { $set: { group_name: patch.name } },
      );
    }

    return Response.json({ group });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});