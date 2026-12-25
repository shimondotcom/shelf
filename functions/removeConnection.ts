import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { connectionId } = await req.json();
    if (!connectionId) return Response.json({ error: 'Missing connectionId' }, { status: 400 });

    const userEmail = user.email.toLowerCase();

    // Service role so a case-mismatched email doesn't block the lookup/delete via RLS.
    const conn = await api.asServiceRole.entities.Connection.get(connectionId);
    if (!conn) return Response.json({ error: 'Not found' }, { status: 404 });

    // Only the requester or recipient may remove the connection.
    const isParticipant =
      conn.requester_email?.toLowerCase() === userEmail ||
      conn.recipient_email?.toLowerCase() === userEmail;
    if (!isParticipant) return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Cancelling a request that was turned down keeps the no, so it can't be sent again.
    if (conn.status === 'declined' && conn.requester_email?.toLowerCase() === userEmail) return Response.json({ success: true });

    await api.asServiceRole.entities.Connection.delete(connectionId);
    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});