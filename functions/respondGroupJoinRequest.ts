import { createClientFromRequest } from '../server/client.js';
import { activeMembership, adminMembership, normEmail, tellAdded, upsertActiveMember } from "./shared/groups.ts";
import { tellAdminsJoined } from "./shared/groupJoins.ts";

// An admin approves or declines someone asking to join, through the group's web link or because
// they found it (shared/findGroups.ts). They hear about a yes, never about a no.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { request_id, action } = await req.json();
    if (!request_id || !['approve', 'decline'].includes(action)) {
      return Response.json({ error: 'Missing or invalid request_id / action.' }, { status: 400 });
    }

    const joinRequest = await api.asServiceRole.entities.GroupJoinRequest.get(request_id).catch(() => null);
    if (!joinRequest) return Response.json({ error: 'Request not found.' }, { status: 404 });

    const email = normEmail(user.email);
    const admin = await adminMembership(api, joinRequest.group_id, email);
    if (!admin) {
      return Response.json({ error: 'Only a group admin can respond to join requests.' }, { status: 403 });
    }
    if (joinRequest.status !== 'pending') {
      return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
    }

    let added = null;
    // Someone who got in another way meanwhile keeps their role.
    if (action === 'approve' && !(await activeMembership(api, joinRequest.group_id, joinRequest.requester_email))) {
      const group = await api.asServiceRole.entities.LendingGroup.get(joinRequest.group_id).catch(() => null);
      if (!group) return Response.json({ error: 'Group not found.' }, { status: 404 });
      const membership = await upsertActiveMember(api, {
        group,
        email: joinRequest.requester_email,
        name: joinRequest.requester_name,
        role: 'member',
        joinMethod: 'link',
        invitedBy: email,
      });
      await tellAdminsJoined(api.asServiceRole.entities, { group, membership, name: joinRequest.requester_name, by: email });
      added = { membership, group };
    }

    const status = action === 'approve' ? 'approved' : 'declined';
    await api.asServiceRole.entities.GroupJoinRequest.update(request_id, {
      status,
      message: '', // what they wrote was only for this
      decided_by_email: email,
      decided_at: new Date().toISOString(),
    });

    if (added) await tellAdded(api, added.membership, added.group, user).catch((e) => console.error('group request told', e.message));
    return Response.json({ status });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});