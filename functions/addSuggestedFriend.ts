import { createClientFromRequest } from '../server/client.js';
import { personName } from "./shared/groups.ts";
import { requestFriend } from "./shared/friends.ts";

// Asks an existing Shelf user to be friends, by their user id (used by the "Suggested for
// you" list), so we never expose or collect emails client-side. They have to accept.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const me = await api.auth.me();
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { user_id } = await req.json();
    if (!user_id) return Response.json({ error: 'user_id is required.' }, { status: 400 });

    const [target] = await api.asServiceRole.entities.User.filter({ id: String(user_id) });
    if (!target || !target.email) {
      return Response.json({ error: 'User not found.' }, { status: 404 });
    }
    if (target.email.toLowerCase() === (me.email || '').toLowerCase()) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }

    const { status } = await requestFriend(api, me, target);
    if (status === 'requested') {
      await api.functions.invoke("sendShelfInviteEmail", { to: target.email, sender_name: personName(me.full_name, me.email) })
        .catch((e) => console.error("Friend request email failed:", e.message));
    }
    return Response.json({ status });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
