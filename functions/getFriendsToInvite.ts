import { createClientFromRequest } from '../server/client.js';
import { adminMembership, normEmail, publicName } from "./shared/groups.ts";
import { friendsOf } from "./shared/friends.ts";

// { group_id } -> the friends an admin can invite to the group: on Shelf and not in it yet.
// Names only. Someone who said no still shows as invited, so the admin isn't told.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { group_id } = await req.json();
    const email = normEmail(user.email);
    if (!(await adminMembership(api, group_id, email))) {
      return Response.json({ error: 'Only a group admin can invite people.' }, { status: 403 });
    }

    const { GroupInvitation, GroupMembership, User } = api.asServiceRole.entities;
    const [friends, members, invitations] = await Promise.all([
      friendsOf(api, email),
      GroupMembership.filter({ group_id, status: 'active' }),
      GroupInvitation.filter({ group_id, status: { $in: ['pending', 'declined'] } }),
    ]);
    const inGroup = new Set(members.map((m) => normEmail(m.user_email)));
    const invited = new Set(invitations.map((i) => normEmail(i.invited_email)));
    const outside = friends.filter((f) => !inGroup.has(f.email));
    const users = outside.length ? await User.filter({ email: { $in: outside.map((f) => f.email) } }) : [];
    const byEmail = new Map(users.filter((u) => !u.disabled).map((u) => [normEmail(u.email), u]));

    return Response.json({
      friends: outside.filter((f) => byEmail.has(f.email)).map((f) => ({
        id: f.id,
        name: publicName(byEmail.get(f.email).full_name, ''),
        photo_url: byEmail.get(f.email).avatar_url || null,
        invited: invited.has(f.email),
      })).sort((a, b) => a.name.localeCompare(b.name)),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
