import { createClientFromRequest } from '../server/client.js';
import { booksInCircle, circles, nearbyState, shareNearby } from "./shared/nearby.ts";

// Shelves of readers who share nearby (shared/nearby.ts), for the map and the Profile page.
//   map -> { circles, share, area }   books (id: of a circle) -> { books }
//   me  -> { share, area }            share (on) -> { share, area } or { needs_area: true }
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { entities } = api.asServiceRole;
    const { action = 'map', id, on } = await req.json();

    if (action === 'me') return Response.json(await nearbyState(entities, user));
    if (action === 'books') return Response.json({ books: await booksInCircle(entities, user, String(id || '')) });
    if (action === 'share') {
      if (typeof on !== 'boolean') return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 400 });
      return Response.json(await shareNearby(entities, user, on));
    }
    const [all, me] = await Promise.all([circles(entities, user), nearbyState(entities, user)]);
    return Response.json({ circles: all, ...me });
  } catch (error) {
    console.error('nearbyShelves', error.message);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
