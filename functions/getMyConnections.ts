import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = user.email.toLowerCase();

    // Use service role so case-mismatched emails (e.g. "Hecht.m10@" vs "hecht.m10@")
    // aren't filtered out by case-sensitive RLS.
    const allConnections = await api.asServiceRole.entities.Connection.list('-created_date', 5000);
    const myConnections = allConnections.filter(c =>
      c.requester_email?.toLowerCase() === userEmail ||
      c.recipient_email?.toLowerCase() === userEmail
    );

    // While a request waits, whoever asked sees only what they typed, and never that they were
    // turned down.
    const asked = (c) => c.requester_email?.toLowerCase() === userEmail && c.status !== 'accepted';
    const shown = myConnections
      .filter((c) => c.status === 'accepted' || c.status === 'pending' || (asked(c) && c.asked_by_email !== undefined))
      .map((c) => (asked(c)
        ? { ...c, status: 'pending', updated_date: c.created_date, recipient_email: c.asked_by_email ? c.recipient_email : '' }
        : c));
    return Response.json({ connections: shown });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});