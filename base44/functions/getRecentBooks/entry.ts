import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    // Only authenticated users can see recent books (prevents scraping)
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Use service role to bypass RLS and get recent books
    const recentBooks = await base44.asServiceRole.entities.Book.list('-created_date', 6);
    
    // Return only basic info (no sensitive borrower data)
    const safeBooks = recentBooks.map(book => ({
      id: book.id,
      title: book.title,
      author: book.author,
      cover_image: book.cover_image,
      status: book.status,
      created_date: book.created_date,
    }));

    return Response.json({ books: safeBooks });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});