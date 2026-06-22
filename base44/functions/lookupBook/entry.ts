import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { isbn } = await req.json();
    if (!isbn) return Response.json({ error: 'ISBN is required' }, { status: 400 });

    const apiKey = Deno.env.get('ISBN_DB_API_KEY');
    const res = await fetch(`https://api2.isbndb.com/book/${isbn.trim()}`, {
      headers: {
        'Authorization': apiKey,
        'Content-Type': 'application/json',
      },
    });

    if (res.status === 404) {
      return Response.json({ found: false });
    }

    if (!res.ok) {
      return Response.json({ error: `ISBNdb error: ${res.status}` }, { status: res.status });
    }

    const data = await res.json();
    const book = data.book;

    if (!book) return Response.json({ found: false });

    // Extract as much information as possible from ISBNdb
    return Response.json({
      found: true,
      title: book.title || book.title_long || "",
      author: book.authors?.[0] || "",
      description: book.synopsis || book.overview || "",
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
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});