import { createClientFromRequest } from '../server/client.js';
import { allBookcases } from './shared/bookcases.ts';

// The street bookcases on /bookcases, for anyone, signed in or not. Kept for a minute, so what
// people add shows up soon.
let cached = null;
let cachedAt = 0;
const TTL_MS = 60 * 1000;

Deno.serve(async (req) => {
  try {
    if (!cached || Date.now() - cachedAt > TTL_MS) {
      cached = await allBookcases(createClientFromRequest(req));
      cachedAt = Date.now();
    }
    return Response.json({ bookcases: cached });
  } catch (error) {
    console.error('getBookcases', error);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
