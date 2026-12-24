import { createClientFromRequest } from '../server/client.js';
import { assignUsername } from "./shared/username.ts";

// Gives the signed-in person a username if they don't have one: their shelf's address.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    return Response.json({ username: await assignUsername(user, (username) => api.auth.updateMe({ username })) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
