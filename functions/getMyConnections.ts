import { createClientFromRequest } from '../server/client.js';
import { normEmail, publicEmail } from "./shared/groups.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = user.email.toLowerCase();

    // Use service role so case-mismatched emails (e.g. "Hecht.m10@" vs "hecht.m10@")
    // aren't filtered out by case-sensitive RLS.
    const [allConnections, users] = await Promise.all([
      api.asServiceRole.entities.Connection.list('-created_date', 5000),
      api.asServiceRole.entities.User.list(null, 5000),
    ]);
    const accounts = new Set(users.map((u) => normEmail(u.email)));
    const myConnections = allConnections.filter(c =>
      c.requester_email?.toLowerCase() === userEmail ||
      c.recipient_email?.toLowerCase() === userEmail
    );

    // While a request waits, whoever asked sees only what they typed, and never that they were
    // turned down.
    const asked = (c) => c.requester_email?.toLowerCase() === userEmail && c.status !== 'accepted';
    // Friends from before requests needed a yes, who never made an account.
    const notJoined = (c) => c.status === 'accepted' && c.requester_email?.toLowerCase() === userEmail
      && !!publicEmail(c.recipient_email) && !accounts.has(normEmail(c.recipient_email));
    const shown = myConnections
      .filter((c) => c.status === 'accepted' || c.status === 'pending' || (asked(c) && c.asked_by_email !== undefined))
      .map((c) => (asked(c)
        ? { ...c, status: 'pending', updated_date: c.created_date, recipient_email: c.asked_by_email ? c.recipient_email : '' }
        : notJoined(c) ? { ...c, not_joined: true } : c));
    return Response.json({ connections: shown });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});