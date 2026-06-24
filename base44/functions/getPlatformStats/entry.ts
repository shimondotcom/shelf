import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Cache the computed stats in memory so we don't recount the whole collection on
// every homepage visit. Recompute at most once per hour.
let cached = null;
let cachedAt = 0;
const TTL_MS = 60 * 60 * 1000; // 1 hour

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const now = Date.now();
    if (cached && (now - cachedAt) < TTL_MS) {
      return Response.json({ ...cached, cached: true });
    }

    // Service role so the count reflects every user's books, regardless of RLS.
    const books = await base44.asServiceRole.entities.Book.list('-created_date', 100000);

    const totalBooks = books.length;
    const availableBooks = books.filter((b) => b.status === 'available').length;
    const owners = new Set(books.map((b) => b.owner_email).filter(Boolean));

    cached = {
      totalBooks,
      availableBooks,
      sharingMembers: owners.size,
    };
    cachedAt = now;

    return Response.json({ ...cached, cached: false });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});