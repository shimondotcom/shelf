import { createClientFromRequest } from '../server/client.js';
import { adminMembership, normEmail, publicEmail, publicName } from "./shared/groups.ts";
import { friendsOf } from "./shared/friends.ts";

// { group_id } -> the friends an admin can add to the group: on Shelf and not in it. The address, which
// the Friends page shows them too, is there so a search can find it.
// in_group: friends who are in it already, so a search says so instead of finding nobody.
// not_joined: friends from before requests needed a yes, who never made an account. They can only
// get an invitation by email. The address stands in for a name.
// was_member: they left or were removed, so they're asked instead of added.
// Someone who said no still shows as invited, so the admin isn't told.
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
      GroupMembership.filter({ group_id }),
      GroupInvitation.filter({ group_id, status: { $in: ['pending', 'declined'] } }),
    ]);
    const inGroup = new Set(members.filter((m) => m.status === 'active').map((m) => normEmail(m.user_email)));
    const ever = new Set(members.map((m) => normEmail(m.user_email)));
    const invited = new Set(invitations.map((i) => normEmail(i.invited_email)));
    const declined = new Set(invitations.filter((i) => i.status === 'declined').map((i) => normEmail(i.invited_email)));
    const outside = friends.filter((f) => !inGroup.has(f.email));
    const users = friends.length ? await User.filter({ email: { $in: friends.map((f) => f.email) } }) : [];
    const byEmail = new Map(users.filter((u) => !u.disabled).map((u) => [normEmail(u.email), u]));

    const accounts = new Set(users.map((u) => normEmail(u.email)));
    const byName = (a, b) => a.name.localeCompare(b.name);
    const shown = (f) => ({
      id: f.id,
      name: publicName(byEmail.get(f.email).full_name, ''),
      email: publicEmail(f.email),
      photo_url: byEmail.get(f.email).avatar_url || null,
    });

    return Response.json({
      not_joined: outside.filter((f) => f.asked && !accounts.has(f.email) && publicEmail(f.email))
        .map((f) => ({ id: f.id, name: f.email, invited: invited.has(f.email), not_joined: true }))
        .sort(byName),
      in_group: friends.filter((f) => inGroup.has(f.email) && byEmail.has(f.email))
        .map((f) => ({ ...shown(f), in_group: true })).sort(byName),
      friends: outside.filter((f) => byEmail.has(f.email)).map((f) => ({
        ...shown(f),
        invited: declined.has(f.email) || (ever.has(f.email) && invited.has(f.email)),
        was_member: ever.has(f.email),
      })).sort(byName),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
