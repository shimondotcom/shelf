import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { bookData } = body;

    if (!bookData || !bookData.library_id || !bookData.title) {
      return Response.json({ error: 'Missing required fields: library_id and title' }, { status: 400 });
    }

    // Verify the library belongs to this user (or user is admin) before creating the book.
    const library = await base44.asServiceRole.entities.Library.filter({ id: bookData.library_id });
    const lib = library[0];
    if (!lib) {
      return Response.json({ error: 'Library not found' }, { status: 404 });
    }
    const ownsLibrary = (lib.owner_email || '').toLowerCase() === (user.email || '').toLowerCase();
    if (!ownsLibrary && user.role !== 'admin') {
      return Response.json({ error: 'You do not have permission to add books to this library' }, { status: 403 });
    }

    // Create the book with service role so the create + read-back never trips client RLS.
    const created = await base44.asServiceRole.entities.Book.create({
      ...bookData,
      owner_email: lib.owner_email || user.email,
      created_by: user.email,
      created_by_id: user.id,
    });

    return Response.json({ book: created });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});