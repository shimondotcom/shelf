import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { bookId } = await req.json();
    if (!bookId) return Response.json({ error: 'bookId is required' }, { status: 400 });

    const book = await base44.asServiceRole.entities.Book.get(bookId);
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });

    // Only the owner may change their own book's status.
    const isOwner =
      (book.owner_email || '').toLowerCase() === (user.email || '').toLowerCase();
    if (!isOwner) return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Only meaningful for books currently marked as personal/reading.
    if (book.status !== 'personal') {
      return Response.json({ success: true, alreadyAvailable: book.status === 'available', title: book.title, status: book.status });
    }

    await base44.asServiceRole.entities.Book.update(bookId, {
      status: 'available',
      status_updated_at: new Date().toISOString(),
    });

    return Response.json({ success: true, title: book.title, status: 'available' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});