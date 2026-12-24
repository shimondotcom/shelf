import { createClientFromRequest } from '../server/client.js';
import { listReading } from "./shared/reading.ts";

// The books the signed-in person is reading, with their page in each.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    return Response.json(await listReading(api.asServiceRole.entities, user));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
