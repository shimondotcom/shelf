import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { isbn, title, author } = body;
    const apiKey = Deno.env.get('ISBN_DB_API_KEY');

    // --- ISBN lookup ---
    if (isbn) {
      // Clean ISBN: remove dashes, spaces, and non-alphanumeric chars
      const cleanIsbn = isbn.replace(/[^0-9Xx]/g, '');
      const res = await fetch(`https://api2.isbndb.com/book/${cleanIsbn}`, {
        headers: { 'Authorization': apiKey, 'Content-Type': 'application/json' },
      });
      if (res.status === 404) return Response.json({ found: false });
      if (!res.ok) return Response.json({ error: `ISBNdb error: ${res.status}` }, { status: res.status });

      const data = await res.json();
      const book = data.book;
      if (!book) return Response.json({ found: false });

      const rawDesc = book.synopsis || book.overview || "";
      const cleanDesc = rawDesc.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

      return Response.json({
        found: true,
        title: (() => {
          const isGarbled = (s) => {
            if (!s) return false;
            // Count non-ASCII characters (codepoint > 127)
            const nonAscii = Array.from(s).filter(c => c.codePointAt(0) > 127).length;
            return nonAscii > 2;
          };
          for (const candidate of [book.title_long, book.title]) {
            if (candidate && !isGarbled(candidate)) return candidate;
          }
          return "";
        })(),
        author: book.authors?.[0] || "",
        description: cleanDesc,
        cover_image: book.image || "",
        published_year: book.date_published?.slice(0, 4) || "",
        publisher: book.publisher || "",
        pages: book.pages || null,
        language: book.language || "",
        subjects: book.subjects || [],
        isbn10: book.isbn || "",
        isbn13: book.isbn13 || "",
        edition: book.edition || "",
        binding: book.binding || "",
      });
    }

    // --- Title/author cover lookup ---
    if (title) {
      const query = encodeURIComponent(`${title} ${author || ""}`.trim());
      const res = await fetch(`https://api2.isbndb.com/books/${query}?page=1&pageSize=1`, {
        headers: { 'Authorization': apiKey, 'Content-Type': 'application/json' },
      });
      if (!res.ok) return Response.json({ found: false });
      const data = await res.json();
      const book = data.books?.[0];
      if (!book || !book.image) return Response.json({ found: false });
      return Response.json({ found: true, cover_image: book.image });
    }

    return Response.json({ error: 'isbn or title is required' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});