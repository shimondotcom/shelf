import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);

    // Use service role to bypass RLS and get recent books
    const recentBooks = await api.asServiceRole.entities.Book.list('-created_date', 6);
    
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