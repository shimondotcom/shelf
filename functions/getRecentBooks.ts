import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);

    // Use service role to bypass RLS and get recent books. The homepage shows them as a row
    // of covers, so books with a cover come first and each title appears once.
    const latest = (await api.asServiceRole.entities.Book.list('-created_date', 60))
      .filter((b) => b.title && b.status !== 'personal');
    const titles = new Set();
    const recentBooks = [...latest.filter((b) => b.cover_image), ...latest.filter((b) => !b.cover_image)]
      .filter((b) => {
        const title = b.title.trim().toLowerCase();
        return !titles.has(title) && titles.add(title);
      })
      .slice(0, 16);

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