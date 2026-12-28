import { createClientFromRequest } from '../server/client.js';
import { countOpened } from "./shared/video.ts";

// Someone opened the video of how Shelf works (/watch). Only the number is kept.
Deno.serve(async (req) => {
  try {
    await countOpened(createClientFromRequest(req).asServiceRole.entities);
    return Response.json({ ok: true });
  } catch (error) {
    console.error('countVideo', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
