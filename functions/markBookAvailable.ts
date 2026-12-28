import { createClientFromRequest } from '../server/client.js';
import { runsBook } from "./shared/household.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { bookId } = await req.json();
    if (!bookId) return Response.json({ error: 'bookId is required' }, { status: 400 });

    const book = await api.asServiceRole.entities.Book.get(bookId);
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });

    // Only the owner, or whoever shares their shelf, may change a book's status.
    if (!(await runsBook(api.asServiceRole.entities, user, book))) return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Only meaningful for books currently marked as personal/reading.
    if (book.status !== 'personal') {
      return Response.json({ success: true, alreadyAvailable: book.status === 'available', title: book.title, status: book.status });
    }

    await api.asServiceRole.entities.Book.update(bookId, {
      status: 'available',
      only_me: false,
      status_updated_at: new Date().toISOString(),
    });

    return Response.json({ success: true, title: book.title, status: 'available' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});