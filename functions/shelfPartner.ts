import { createClientFromRequest } from '../server/client.js';
import { answerPartner, cancelInvite, invitePartner, sharingStatus, stopSharing } from "./shared/sharing.ts";

// Two people sharing one shelf (shared/household.ts): { action, id }
//   'status'             who they share with, and invitations waiting
//   'invite'             id: the friendship with whom they want to share
//   'accept', 'decline'  id: the invitation, only for the person it's for
//   'cancel'             take back an invitation nobody answered
//   'stop'               either of them; each keeps their own books
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { action = 'status', id } = await req.json();
    const { entities } = api.asServiceRole;

    let done = {};
    if (action === 'invite') done = await invitePartner(api, user, String(id || ''));
    else if (action === 'accept' || action === 'decline') done = await answerPartner(api, user, String(id || ''), action === 'accept');
    else if (action === 'cancel') done = await cancelInvite(entities, user);
    else if (action === 'stop') done = await stopSharing(api, user);
    else if (action !== 'status') return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 400 });
    if (done.error) return Response.json({ error: done.error }, { status: done.status });

    return Response.json({ ...(await sharingStatus(entities, user)), ...(action !== 'status' && { result: done.status, name: done.name }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
