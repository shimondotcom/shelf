import { createClientFromRequest } from '../server/client.js';
import { household } from "./shared/household.ts";
import { progress } from "./shared/groupGoal.ts";
import { activeMembership, normEmail, groupSharedBooks, publicEmail, publicName } from "./shared/groups.ts";

// Everything on a group's page. Private: only approved members get it back, and of each other
// they get names, never addresses.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { group_id } = await req.json();
    if (!group_id) return Response.json({ error: 'Missing group_id' }, { status: 400 });

    const email = normEmail(user.email);
    const membership = await activeMembership(api, group_id, email);
    if (!membership && user.role !== 'admin') {
      return Response.json({ error: 'You are not a member of this group.' }, { status: 403 });
    }

    const group = await api.asServiceRole.entities.LendingGroup.get(group_id).catch(() => null);
    if (!group) return Response.json({ error: 'Group not found.' }, { status: 404 });

    const isAdmin = membership?.role === 'admin' || user.role === 'admin';
    const [members, requests, invitations, books, mine] = await Promise.all([
      api.asServiceRole.entities.GroupMembership.filter({ group_id, status: 'active' }),
      isAdmin ? api.asServiceRole.entities.GroupJoinRequest.filter({ group_id, status: 'pending' }) : [],
      isAdmin ? api.asServiceRole.entities.GroupInvitation.filter({ group_id, status: 'pending' }) : [],
      groupSharedBooks(api, group_id, { evenClosed: true }),
      household(api.asServiceRole.entities, email),
    ]);
    const readable = books.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        cover_image: b.cover_image,
        status: b.status,
        due_date: b.due_date,
        mine: mine.includes(normEmail(b.owner_email)),
        owner_name: publicName(b.owner_name, ""),
        library_id: b.library_id,
        isbn: b.isbn,
        description: b.description,
        subjects: b.subjects,
        published_year: b.published_year,
        created_date: b.created_date,
      }));

    return Response.json({
      group: {
        id: group.id,
        name: group.name,
        description: group.description || '',
        photo_url: group.photo_url || null,
        join_link_active: !!group.join_link_active,
        members_share: group.members_share !== false,
        city: group.city?.name || '', // people can find it (findGroups.ts)
        goal: progress(group, members.length), // null once it's open (groupGoal.ts)
        join_token: isAdmin ? group.join_token : null,
      },
      myRole: isAdmin ? 'admin' : 'member',
      members: members.map((m) => ({
        id: m.id,
        user_email: normEmail(m.user_email) === email ? m.user_email : '',
        user_name: publicName(m.user_name, ""),
        role: m.role,
        joined_at: m.joined_at,
        isMe: normEmail(m.user_email) === email,
      })),
      requests: requests.map((r) => ({
        id: r.id,
        requester_email: publicEmail(r.requester_email),
        requester_name: r.requester_name,
        message: r.message || '',
      })),
      invitations: invitations.map((i) => ({
        id: i.id,
        invited_email: publicEmail(i.invited_email),
        invited_name: i.invited_name || '',
      })),
      books: readable,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});