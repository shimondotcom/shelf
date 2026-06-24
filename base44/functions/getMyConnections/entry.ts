import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = user.email.toLowerCase();

    // Use service role so case-mismatched emails (e.g. "Hecht.m10@" vs "hecht.m10@")
    // aren't filtered out by case-sensitive RLS.
    const allConnections = await base44.asServiceRole.entities.Connection.list('-created_date', 500);
    const myConnections = allConnections.filter(c =>
      c.requester_email?.toLowerCase() === userEmail ||
      c.recipient_email?.toLowerCase() === userEmail
    );

    return Response.json({ connections: myConnections });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});