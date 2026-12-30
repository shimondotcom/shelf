import { createClientFromRequest } from '../server/client.js';
import { bookWorth } from './shared/bookWorth.ts';
import { damageCovered, depositsEnabled } from './shared/deposits.ts';

// Cache the computed stats in memory so we don't recount the whole collection on
// every visit to /how. Recompute at most once per hour.
let cached = null;
let cachedAt = 0;
const TTL_MS = 60 * 60 * 1000; // 1 hour

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);

    const now = Date.now();
    if (cached && (now - cachedAt) < TTL_MS) {
      return Response.json({ ...cached, deposits: depositsEnabled(), damage: damageCovered(), cached: true });
    }

    // Service role so the count reflects every user's books, regardless of RLS.
    const books = await api.asServiceRole.entities.Book.list('-created_date', 100000);

    const totalBooks = books.length;
    const availableBooks = books.filter((b) => b.status === 'available').length;
    const owners = new Set(books.map((b) => b.owner_email).filter(Boolean));

    cached = {
      totalBooks,
      availableBooks,
      sharingMembers: owners.size,
      worth: bookWorth(books),
    };
    cachedAt = now;

    return Response.json({ ...cached, deposits: depositsEnabled(), damage: damageCovered(), cached: false });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});