import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { normEmail } from "../../shared/groups.ts";

// The signed-in member's groups, plus invitations and requests awaiting them.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const email = normEmail(user.email);

    const memberships = await base44.asServiceRole.entities.GroupMembership.filter({
      user_email: email,
      status: 'active',
    });

    const groups = [];
    for (const membership of memberships) {
      const group = await base44.asServiceRole.entities.LendingGroup.get(membership.group_id).catch(() => null);
      if (!group) continue;

      const members = await base44.asServiceRole.entities.GroupMembership.filter({
        group_id: group.id,
        status: 'active',
      });
      const books = await base44.asServiceRole.entities.Book.filter({ shared_group_ids: group.id });
      const pendingRequests = membership.role === 'admin'
        ? await base44.asServiceRole.entities.GroupJoinRequest.filter({ group_id: group.id, status: 'pending' })
        : [];

      groups.push({
        id: group.id,
        name: group.name,
        description: group.description || '',
        role: membership.role,
        memberCount: members.length,
        bookCount: books.filter((b) => b.status !== 'personal').length,
        pendingRequestCount: pendingRequests.length,
      });
    }

    groups.sort((a, b) => a.name.localeCompare(b.name));

    const invitations = await base44.asServiceRole.entities.GroupInvitation.filter({
      invited_email: email,
      status: 'pending',
    });
    const requests = await base44.asServiceRole.entities.GroupJoinRequest.filter({
      requester_email: email,
      status: 'pending',
    });

    return Response.json({
      groups,
      invitations: invitations.map((i) => ({
        id: i.id,
        group_id: i.group_id,
        group_name: i.group_name,
        token: i.token,
        invited_by_name: i.invited_by_name || '',
      })),
      requests: requests.map((r) => ({
        id: r.id,
        group_id: r.group_id,
        group_name: r.group_name,
      })),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});