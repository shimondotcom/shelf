import { createClientFromRequest } from '../server/client.js';
import { readingBoard } from "./shared/readingBoard.ts";

// A group's reading board, and joining, leaving or cheering on it (see shared/readingBoard.ts).
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { status, ...result } = await readingBoard(api, user, await req.json());
    return Response.json(result, { status: status || 200 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
