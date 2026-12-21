import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = user.email.toLowerCase();

    // Use service role so case-mismatched emails (e.g. "Hecht.m10@" vs "hecht.m10@")
    // aren't filtered out by case-sensitive RLS.
    const allConnections = await api.asServiceRole.entities.Connection.list('-created_date', 500);
    const myConnections = allConnections.filter(c =>
      c.requester_email?.toLowerCase() === userEmail ||
      c.recipient_email?.toLowerCase() === userEmail
    );

    return Response.json({ connections: myConnections });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});