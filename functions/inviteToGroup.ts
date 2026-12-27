import { createClientFromRequest } from '../server/client.js';
import { activeMembership, adminMembership, newToken, normEmail, personName, publicEmail, publicName, sendGroupInviteEmail, tellAdded, tellInvited, upsertActiveMember } from "./shared/groups.ts";
import { friendsOf } from "./shared/friends.ts";
import { tellAdminsJoined } from "./shared/groupJoins.ts";

// An admin invites someone by email: the invite grants nothing until they accept it. Or they
// add a friend who is already on Shelf, by connection_id (from getFriendsToInvite), so the
// friend's address stays private. The friend is in at once and told so. Only someone who was in
// the group before, or never made an account, gets an invitation instead, and nobody who said no is added or asked again.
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
    if (connection_id && (friendUser ? friendUser.disabled : !friend?.asked)) {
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

    if (friend) {
      const { GroupInvitation, GroupMembership } = api.asServiceRole.entities;
      const [asked, [before]] = await Promise.all([
        GroupInvitation.filter({ group_id, invited_email: target, status: { $in: ['pending', 'declined'] } }),
        GroupMembership.filter({ group_id, user_email: target }),
      ]);
      // They said no, which the admin isn't told, or were asked and haven't answered yet.
      if (asked.some((i) => i.status === 'declined') || ((before || !friendUser) && asked.length)) {
        return Response.json({ status: 'invited', reached: true });
      }
      if (!before && friendUser) {
        const added = await upsertActiveMember(api, { group, email: target, name: publicName(friendUser.full_name, ''), joinMethod: 'friend', invitedBy: email });
        for (const i of asked) await GroupInvitation.update(i.id, { status: 'accepted', accepted_at: new Date().toISOString() });
        const [reached] = await Promise.all([
          tellAdded(api, added, group, user),
          tellAdminsJoined(api.asServiceRole.entities, { group, membership: added, name: friendUser.full_name, by: email }),
        ]);
        return Response.json({ status: 'added', reached });
      }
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
        invited_name: friend ? publicName(friendUser?.full_name, '') : (name || '').trim(),
        invited_by_email: email,
        invited_by_name: user.full_name || publicEmail(email),
        token: newToken(),
        status: 'pending',
      });
    }

    if (friendUser) return Response.json({ status: 'invited', reached: await tellInvited(api, invitation, group, user) });

    const emailed = await sendGroupInviteEmail(api, {
      to: target,
      groupName: group.name,
      inviterName: personName(user.full_name, email),
      inviterEmail: email,
      token: invitation.token,
    }).catch((e) => console.error('Group invite email failed', e?.message));

    return Response.json(friend ? { status: 'invited', reached: !!emailed?.sent } : { invitation });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});