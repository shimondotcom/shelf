import { createClientFromRequest } from '../server/client.js';
import { adminCount, adminMembership, normEmail } from "./shared/groups.ts";
import { leaveGroup } from "./shared/invites.ts";

// Promote a member to admin, demote an admin, or remove a member. Anyone can leave.
// A group always keeps at least one admin.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { membership_id, action } = await req.json();
    if (!membership_id || !['promote', 'demote', 'remove', 'leave'].includes(action)) {
      return Response.json({ error: 'Missing or invalid membership_id / action.' }, { status: 400 });
    }

    const membership = await api.asServiceRole.entities.GroupMembership.get(membership_id).catch(() => null);
    if (!membership || membership.status !== 'active') {
      return Response.json({ error: 'Member not found.' }, { status: 404 });
    }

    const email = normEmail(user.email);
    if (action === 'leave') {
      if (normEmail(membership.user_email) !== email) return Response.json({ error: 'Member not found.' }, { status: 404 });
      if (await leaveGroup(api.asServiceRole.entities, membership)) return Response.json({ status: 'left' });
      return Response.json({ error: 'A group needs at least one admin — make someone else an admin first.' }, { status: 409 });
    }

    const admin = await adminMembership(api, membership.group_id, email);
    if (!admin) {
      return Response.json({ error: 'Only a group admin can manage members.' }, { status: 403 });
    }

    const isTargetAdmin = membership.role === 'admin';
    if (isTargetAdmin && action !== 'promote') {
      const admins = await adminCount(api, membership.group_id);
      if (admins <= 1) {
        return Response.json(
          { error: 'A group needs at least one admin — make someone else an admin first.' },
          { status: 409 },
        );
      }
    }

    const patch =
      action === 'promote' ? { role: 'admin' }
      : action === 'demote' ? { role: 'member' }
      : { status: 'removed' };

    await api.asServiceRole.entities.GroupMembership.update(membership_id, patch);
    return Response.json({ status: action === 'remove' ? 'removed' : 'active', role: patch.role || membership.role });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});