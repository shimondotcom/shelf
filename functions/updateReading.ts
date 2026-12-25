import { createClientFromRequest } from '../server/client.js';
import { saveReading } from "./shared/reading.ts";

// Starts a book, moves to another page, or finishes or stops it (see shared/reading.ts).
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { status, ...result } = await saveReading(api.asServiceRole.entities, user, await req.json());
    return Response.json(result, { status: status || 200 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
