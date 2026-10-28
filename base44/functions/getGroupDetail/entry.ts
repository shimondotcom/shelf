import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { activeMembership, normEmail } from "../../shared/groups.ts";

// Everything on a group's page. Private: only approved members get it back.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { group_id } = await req.json();
    if (!group_id) return Response.json({ error: 'Missing group_id' }, { status: 400 });

    const email = normEmail(user.email);
    const membership = await activeMembership(base44, group_id, email);
    if (!membership && user.role !== 'admin') {
      return Response.json({ error: 'You are not a member of this group.' }, { status: 403 });
    }

    const group = await base44.asServiceRole.entities.LendingGroup.get(group_id).catch(() => null);
    if (!group) return Response.json({ error: 'Group not found.' }, { status: 404 });

    const members = await base44.asServiceRole.entities.GroupMembership.filter({
      group_id,
      status: 'active',
    });
    const isAdmin = membership?.role === 'admin' || user.role === 'admin';

    const requests = isAdmin
      ? await base44.asServiceRole.entities.GroupJoinRequest.filter({ group_id, status: 'pending' })
      : [];
    const invitations = isAdmin
      ? await base44.asServiceRole.entities.GroupInvitation.filter({ group_id, status: 'pending' })
      : [];

    const books = await base44.asServiceRole.entities.Book.filter({ shared_group_ids: group_id });
    const readable = books
      .filter((b) => b.status !== 'personal')
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'available' ? -1 : 1;
        return (a.title || '').localeCompare(b.title || '');
      })
      .map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        cover_image: b.cover_image,
        status: b.status,
        due_date: b.due_date,
        owner_email: b.owner_email,
        owner_name: b.owner_name,
        library_id: b.library_id,
        isbn: b.isbn,
        description: b.description,
        subjects: b.subjects,
      }));

    return Response.json({
      group: {
        id: group.id,
        name: group.name,
        description: group.description || '',
        join_link_active: !!group.join_link_active,
        join_token: isAdmin ? group.join_token : null,
      },
      myRole: isAdmin ? 'admin' : 'member',
      members: members.map((m) => ({
        id: m.id,
        user_email: m.user_email,
        user_name: m.user_name,
        role: m.role,
        joined_at: m.joined_at,
        isMe: m.user_email === email,
      })),
      requests: requests.map((r) => ({
        id: r.id,
        requester_email: r.requester_email,
        requester_name: r.requester_name,
        message: r.message || '',
      })),
      invitations: invitations.map((i) => ({
        id: i.id,
        invited_email: i.invited_email,
        invited_name: i.invited_name || '',
      })),
      books: readable,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});