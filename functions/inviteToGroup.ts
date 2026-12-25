import { createClientFromRequest } from '../server/client.js';
import { activeMembership, adminMembership, newToken, normEmail, personName, publicEmail, publicName, sendGroupInviteEmail, tellInvited } from "./shared/groups.ts";
import { friendsOf } from "./shared/friends.ts";

// An admin invites someone by email, or a friend of theirs who is already on Shelf by
// connection_id (from getFriendsToInvite), so the friend's address stays private. The invite grants nothing on its own:
// the recipient must accept it before they can see the group.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { group_id, email: inviteEmail, name, connection_id } = await req.json();
    if (!group_id) return Response.json({ error: 'Missing group_id' }, { status: 400 });

    const email = normEmail(user.email);
    const admin = await adminMembership(api, group_id, email);
    if (!admin) {
      return Response.json({ error: 'Only a group admin can invite people.' }, { status: 403 });
    }

    const friend = connection_id ? (await friendsOf(api, email)).find((f) => f.id === connection_id) : null;
    const [friendUser] = friend ? await api.asServiceRole.entities.User.filter({ email: friend.email }) : [];
    if (connection_id && (!friendUser || friendUser.disabled)) {
      return Response.json({ error: "You're not friends with this person on Shelf." }, { status: 404 });
    }

    const target = friend ? friend.email : normEmail(inviteEmail);
    if (!target || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) {
      return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }

    const group = await api.asServiceRole.entities.LendingGroup.get(group_id).catch(() => null);
    if (!group) return Response.json({ error: 'Group not found.' }, { status: 404 });

    if (await activeMembership(api, group_id, target)) {
      return Response.json({ error: 'They are already a member of this group.' }, { status: 409 });
    }

    // Asked before. Also after a no, which the admin isn't told, so asking again can't pester anyone.
    if (friend) {
      const before = await api.asServiceRole.entities.GroupInvitation.filter({ group_id, invited_email: target, status: { $in: ['pending', 'declined'] } });
      if (before.length) return Response.json({ status: 'invited', reached: true });
    }

    let invitation = (await api.asServiceRole.entities.GroupInvitation.filter({
      group_id,
      invited_email: target,
      status: 'pending',
    }))[0] || null;

    if (!invitation) {
      invitation = await api.asServiceRole.entities.GroupInvitation.create({
        group_id,
        group_name: group.name,
        invited_email: target,
        invited_name: friend ? publicName(friendUser.full_name, '') : (name || '').trim(),
        invited_by_email: email,
        invited_by_name: user.full_name || publicEmail(email),
        token: newToken(),
        status: 'pending',
      });
    }

    if (friend) return Response.json({ status: 'invited', reached: await tellInvited(api, invitation, group, user) });

    await sendGroupInviteEmail(api, {
      to: target,
      groupName: group.name,
      inviterName: personName(user.full_name, email),
      inviterEmail: email,
      token: invitation.token,
    }).catch((e) => console.error('Group invite email failed', e?.message));

    return Response.json({ invitation });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});