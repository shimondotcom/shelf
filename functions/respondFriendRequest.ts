import { createClientFromRequest } from '../server/client.js';
import { normEmail } from "./shared/groups.ts";
import { acceptFriend } from "./shared/friends.ts";

// { connection_id, action: "accept" | "decline" }. Only the person who was asked can answer.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { connection_id, action } = await req.json();
    if (!connection_id || !['accept', 'decline'].includes(action)) {
      return Response.json({ error: 'connection_id and action are required.' }, { status: 400 });
    }
    const [connection] = await api.asServiceRole.entities.Connection.filter({ id: String(connection_id) });
    if (!connection || normEmail(connection.recipient_email) !== normEmail(user.email)) {
      return Response.json({ error: 'This friend request is no longer there.' }, { status: 404 });
    }
    if (connection.status !== 'pending') return Response.json({ status: connection.status, alreadyHandled: true });

    if (action === 'accept') await acceptFriend(api, connection, user);
    // Kept, so the same person can't ask again. The one who asked isn't told.
    else await api.asServiceRole.entities.Connection.update(connection.id, { status: 'declined' });
    return Response.json({ status: action === 'accept' ? 'accepted' : 'declined' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
