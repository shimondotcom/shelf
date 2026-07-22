import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { mapBook } from '../../shared/isbndb.ts';

// Verifies a batch of AI-extracted { title, author } guesses against ISBNdb,
// running the lookups concurrently. Returns, for each input, the best match
// plus a few alternates so the UI can offer "did you mean" choices.

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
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
        const query = encodeURIComponent(`${title} ${q.author || ''}`.trim());
        const res = await fetch(`https://api2.isbndb.com/books/${query}?page=1&pageSize=5`, {
          headers: { 'Authorization': apiKey, 'Content-Type': 'application/json' },
        });
        if (!res.ok) return { found: false, query: q, matches: [] };
        const data = await res.json();
        const books = data.books || [];
        if (books.length === 0) return { found: false, query: q, matches: [] };
        const best = books.find((b: any) => b.image) || books[0];
        return {
          found: true,
          query: q,
          ...mapBook(best),
          matches: books.slice(0, 5).map(mapBook),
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