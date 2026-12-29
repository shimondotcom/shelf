import { createClientFromRequest } from '../server/client.js';
import { publicBookcase } from './shared/bookcases.ts';

// The street bookcases on /bookcases, for anyone, signed in or not. They change rarely.
let cached = null;
let cachedAt = 0;
const TTL_MS = 10 * 60 * 1000;

Deno.serve(async (req) => {
  try {
    if (!cached || Date.now() - cachedAt > TTL_MS) {
      const api = createClientFromRequest(req);
      const rows = await api.asServiceRole.entities.Bookcase.filter({ gone: false }, 'id', 10000);
      cached = rows.map(publicBookcase);
      cachedAt = Date.now();
    }
    return Response.json({ bookcases: cached });
  } catch (error) {
    console.error('getBookcases', error);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
