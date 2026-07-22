import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Public endpoint: anyone (logged in or not) viewing a public shelf can add
// themselves to a book's waitlist. Uses the service role so RLS doesn't block
// visitors whose email differs from the record's email.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { book_id, name, email } = await req.json();

    if (!book_id || !email) {
      return Response.json({ error: 'Missing required fields: book_id and email' }, { status: 400 });
    }
    const cleanEmail = String(email).trim().toLowerCase();

    const books = await base44.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });

    // Don't add duplicate waitlist entries for the same person + book.
    const existing = await base44.asServiceRole.entities.Waitlist.filter({ book_id });
    const already = existing.find(w => (w.email || '').toLowerCase() === cleanEmail && !w.notified);
    if (already) {
      return Response.json({ success: true, alreadyOnList: true });
    }

    await base44.asServiceRole.entities.Waitlist.create({
      book_id,
      book_title: book.title,
      library_id: book.library_id,
      name: name ? String(name).trim() : null,
      email: cleanEmail,
      notified: false,
    });

    return Response.json({ success: true, position: existing.filter(w => !w.notified).length + 1 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});