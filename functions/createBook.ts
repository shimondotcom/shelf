import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { bookData, allowDuplicate, notifyFriends = true } = body;

    if (!bookData || !bookData.library_id || !bookData.title) {
      return Response.json({ error: 'Missing required fields: library_id and title' }, { status: 400 });
    }

    // Verify the library belongs to this user (or user is admin) before creating the book.
    const library = await api.asServiceRole.entities.Library.filter({ id: bookData.library_id });
    const lib = library[0];
    if (!lib) {
      return Response.json({ error: 'Library not found' }, { status: 404 });
    }
    const ownsLibrary = (lib.owner_email || '').toLowerCase() === (user.email || '').toLowerCase();
    if (!ownsLibrary && user.role !== 'admin') {
      return Response.json({ error: 'You do not have permission to add books to this library' }, { status: 403 });
    }

    // Duplicate check: same ISBN already in this library. Unless the user has
    // explicitly confirmed it's a second copy (allowDuplicate), flag it.
    if (bookData.isbn && !allowDuplicate) {
      const existing = await api.asServiceRole.entities.Book.filter({
        library_id: bookData.library_id,
        isbn: bookData.isbn,
      });
      if (existing.length > 0) {
        return Response.json(
          { error: 'duplicate', duplicate: true, existingTitle: existing[0].title },
          { status: 409 }
        );
      }
    }

    // Create the book with service role so the create + read-back never trips client RLS.
    // The loan fields are set only by lending the book.
    const { id: _id, borrower_email: _be, borrower_name: _bn, due_date: _dd, checked_out_date: _cd, ...details } = bookData;
    const created = await api.asServiceRole.entities.Book.create({
      ...details,
      status: bookData.status === 'personal' ? 'personal' : 'available',
      owner_email: lib.owner_email || user.email,
      created_by: user.email,
      created_by_id: user.id,
    });

    // Queue a digestible "new book" notification for each of the owner's friends.
    // These are batched into the weekly digest rather than emailed immediately.
    // notifyFriends: false (the Dewey simulator) adds the book without telling anyone.
    if (created.status === 'available' && notifyFriends !== false) {
      try {
        const ownerEmail = (lib.owner_email || user.email || '').toLowerCase();
        const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
        const allConnections = await api.asServiceRole.entities.Connection.filter({ status: 'accepted' });
        const friendEmails = allConnections
          .filter(c => c.requester_email?.toLowerCase() === ownerEmail || c.recipient_email?.toLowerCase() === ownerEmail)
          .map(c => c.requester_email?.toLowerCase() === ownerEmail ? c.recipient_email : c.requester_email)
          .filter(Boolean);

        if (friendEmails.length > 0) {
          const shelfUsername = lib.owner_username || (lib.owner_email || '').split('@')[0];
          const shelfUrl = `${appUrl}/shelf/${shelfUsername}`;
          const payload = {
            sender_name: lib.owner_name || user.full_name || shelfUsername,
            sender_email: lib.owner_email || user.email,
            shelf_url: shelfUrl,
            book_id: created.id,
            title: created.title,
            author: created.author || '',
            cover_image: created.cover_image || '',
          };
          await api.asServiceRole.entities.NotificationQueue.bulkCreate(
            friendEmails.map(email => ({
              recipient_email: email,
              category: 'digestible',
              event_type: 'new_book_added',
              payload,
              status: 'pending',
            }))
          );
        }
      } catch (err) {
        // Queuing is best-effort — never block book creation on it.
        console.error('Failed to queue new-book notifications:', err.message);
      }
    }

    return Response.json({ book: created });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});