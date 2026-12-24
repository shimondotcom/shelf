import { createClientFromRequest } from '../server/client.js';
import { ratingsOf } from "./shared/history.ts";

// The signed-in person's score, from lending and borrowing together.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    return Response.json(await ratingsOf(api.asServiceRole.entities, user.email));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
