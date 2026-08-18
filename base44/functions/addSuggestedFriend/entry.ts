import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Adds an existing Shelf user as a friend by their user id (used by the
// "Suggested for you" list). Mirrors addConnection but keys off the user id
// (so we never expose/collect emails client-side) and skips the shelf-invite
// email since the recipient already has an account.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { user_id } = await req.json();
    if (!user_id) return Response.json({ error: 'user_id is required.' }, { status: 400 });

    const myEmail = (me.email || '').toLowerCase();

    const target = await base44.asServiceRole.entities.User.get(user_id);
    if (!target || !target.email) {
      return Response.json({ error: 'User not found.' }, { status: 404 });
    }

    const targetEmail = (target.email || '').toLowerCase();
    if (targetEmail === myEmail) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }

    // Service role so case-mismatched emails aren't hidden by RLS.
    const all = await base44.asServiceRole.entities.Connection.list('-created_date', 1000);
    const exists = all.find((c) => {
      const r = (c.requester_email || '').toLowerCase();
      const p = (c.recipient_email || '').toLowerCase();
      return (r === myEmail && p === targetEmail) || (r === targetEmail && p === myEmail);
    });
    if (exists) return Response.json({ connection: exists, alreadyExists: true });

    const connection = await base44.asServiceRole.entities.Connection.create({
      requester_email: me.email,
      requester_name: me.full_name,
      recipient_email: target.email,
      recipient_name: target.full_name,
      status: 'accepted',
    });

    return Response.json({ connection });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});