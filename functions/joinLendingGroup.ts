import { createClientFromRequest } from '../server/client.js';
import { goalOf } from "./shared/groupGoal.ts";
import { activeMembership, normEmail, upsertActiveMember } from "./shared/groups.ts";
import { askToJoin } from "./shared/groupRequests.ts";
import { tellAdminsJoined } from "./shared/groupJoins.ts";

// Entry point for anyone arriving from a group link or an invitation email.
//   resolve        — describe what the token offers (never grants access)
//   request        — ask to join a group via its shareable link (admin approval required)
//   accept_invite  — accept a direct invitation from an admin
//   decline_invite — decline a direct invitation
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { action = 'resolve', token, message } = await req.json();
    if (!token) return Response.json({ error: 'Missing token' }, { status: 400 });

    const email = normEmail(user.email);

    const invitation = (await api.asServiceRole.entities.GroupInvitation.filter({ token }))[0] || null;
    const group = invitation
      ? await api.asServiceRole.entities.LendingGroup.get(invitation.group_id).catch(() => null)
      : (await api.asServiceRole.entities.LendingGroup.filter({ join_token: token }))[0] || null;

    if (!group) {
      return Response.json({ error: 'This link is no longer valid.' }, { status: 404 });
    }

    const membership = await activeMembership(api, group.id, email);
    const pendingRequest = (await api.asServiceRole.entities.GroupJoinRequest.filter({
      group_id: group.id,
      requester_email: email,
      status: 'pending',
    }))[0] || null;

    if (action === 'resolve') {
      return Response.json({
        kind: invitation ? 'invite' : 'link',
        group: { id: group.id, name: group.name, description: group.description || '', photo_url: group.photo_url || null },
        invitation: invitation
          ? { id: invitation.id, status: invitation.status, invited_name: invitation.invited_name || '' }
          : null,
        goal: await goalOf(api.asServiceRole.entities, group.id), // null once it's open
        isMember: !!membership,
        role: membership?.role || null,
        requestPending: !!pendingRequest,
        linkActive: !!group.join_link_active,
      });
    }

    if (action === 'accept_invite') {
      if (!invitation) return Response.json({ error: 'This invitation is no longer valid.' }, { status: 404 });
      if (invitation.status === 'accepted') {
        return Response.json({ status: 'member', group: { id: group.id, name: group.name } });
      }
      if (invitation.status !== 'pending') {
        return Response.json({ error: 'This invitation is no longer open.' }, { status: 409 });
      }
      // Someone who got in another way meanwhile keeps their role.
      if (!membership) {
        const joined = await upsertActiveMember(api, {
          group,
          email,
          name: user.full_name,
          role: 'member',
          joinMethod: 'invite',
          invitedBy: invitation.invited_by_email,
        });
        await tellAdminsJoined(api.asServiceRole.entities, { group, membership: joined, name: user.full_name });
      }
      await api.asServiceRole.entities.GroupInvitation.update(invitation.id, {
        status: 'accepted',
        accepted_at: new Date().toISOString(),
      });
      return Response.json({ status: 'member', group: { id: group.id, name: group.name }, goal: await goalOf(api.asServiceRole.entities, group.id) });
    }

    if (action === 'decline_invite') {
      if (!invitation) return Response.json({ error: 'This invitation is no longer valid.' }, { status: 404 });
      await api.asServiceRole.entities.GroupInvitation.update(invitation.id, { status: 'declined' });
      return Response.json({ status: 'declined' });
    }

    if (action === 'request') {
      if (membership) {
        return Response.json({ status: 'member', group: { id: group.id, name: group.name } });
      }
      if (!group.join_link_active) {
        return Response.json({ error: 'This group is not accepting new members right now.' }, { status: 403 });
      }
      const { status } = await askToJoin(api, user, group, message);
      if (status === 'too_many') return Response.json({ error: "You've asked to join a lot of groups today. Please try again tomorrow." }, { status: 429 });
      return Response.json({ status, group: { id: group.id, name: group.name } });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});