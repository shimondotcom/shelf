import { createClientFromRequest } from '../server/client.js';
import { mapBook, searchBooks } from './shared/isbndb.ts';

// Verifies a batch of AI-extracted { title, author } guesses against the catalogue (ISBNdb, or Open Library without a key),
// running the lookups concurrently. Returns, for each input, the best match
// plus the other editions and books found: "did you mean" choices, and what
// pickMatch (server/agent/conversation.js) chooses the right edition from.

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { queries } = await req.json();
    if (!Array.isArray(queries) || queries.length === 0) {
      return Response.json({ error: 'queries array is required' }, { status: 400 });
    }
    // Guard against runaway batches.
    const capped = queries.slice(0, 25);
    const apiKey = Deno.env.get('ISBN_DB_API_KEY');

    const lookupOne = async (q: { title?: string; author?: string }) => {
      const title = (q.title || '').trim();
      if (!title) return { found: false, query: q, matches: [] };
      try {
        const books = await searchBooks(apiKey, `${title} ${q.author || ''}`.trim(), 20);
        if (books.length === 0) return { found: false, query: q, matches: [] };
        const best = books.find((b: any) => b.image) || books[0];
        return {
          found: true,
          query: q,
          ...mapBook(best),
          matches: books.map(mapBook),
        };
      } catch (_e) {
        return { found: false, query: q, matches: [] };
      }
    };

    const results = await Promise.all(capped.map(lookupOne));
    return Response.json({ results });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});