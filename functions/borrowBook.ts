import { createClientFromRequest } from '../server/client.js';
import { personName } from "./shared/groups.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { book_id, borrower_name, borrower_email, due_date } = body;

    if (!book_id || !borrower_email) {
      return Response.json({ error: 'Missing required fields: book_id and borrower_email' }, { status: 400 });
    }

    // Look up the book with service role (borrower has no RLS update access to it).
    const books = await api.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    if (book.status !== 'available') {
      return Response.json({ error: 'This book is no longer available to borrow.' }, { status: 409 });
    }

    const todayStr = new Date().toISOString().split('T')[0];

    const updated = await api.asServiceRole.entities.Book.update(book_id, {
      status: 'checked_out',
      borrower_name: borrower_name || user.full_name || '',
      borrower_email: borrower_email,
      due_date: due_date || null,
      checked_out_date: todayStr,
      status_updated_at: new Date().toISOString(),
    });

    await api.asServiceRole.entities.LendingHistory.create({
      book_id: book_id,
      book_title: book.title,
      library_id: book.library_id,
      borrower_name: borrower_name || user.full_name || '',
      borrower_email: borrower_email,
      checked_out_date: todayStr,
      due_date: due_date || null,
      status: 'out',
    });

    // Notify both parties
    const borrowerName = personName(borrower_name || user.full_name, borrower_email);
    const dueText = due_date ? ` Due ${new Date(due_date).toLocaleDateString()}.` : '';
    const notifications = [
      {
        recipient_email: borrower_email,
        type: 'book_borrowed',
        title: 'You borrowed a book',
        message: `You borrowed "${book.title}" from ${book.owner_name || 'a friend'}.${dueText}`,
        book_id: book_id,
        book_title: book.title,
        read: false,
      },
    ];
    if (book.owner_email) {
      notifications.push({
        recipient_email: book.owner_email,
        type: 'book_lent',
        title: 'Your book was borrowed',
        message: `${borrowerName} borrowed "${book.title}" from you.${dueText}`,
        book_id: book_id,
        book_title: book.title,
        read: false,
      });
    }
    await api.asServiceRole.entities.Notification.bulkCreate(notifications);

    // Lending a book implies trust — auto-create an accepted friendship between
    // the lender (book owner) and the borrower if one doesn't already exist.
    if (book.owner_email && borrower_email) {
      const lenderLower = book.owner_email.toLowerCase();
      const borrowerLower = borrower_email.toLowerCase();
      if (lenderLower !== borrowerLower) {
        const allConnections = await api.asServiceRole.entities.Connection.list('-created_date', 1000);
        const alreadyConnected = allConnections.find(c => {
          const r = (c.requester_email || '').toLowerCase();
          const p = (c.recipient_email || '').toLowerCase();
          return (r === lenderLower && p === borrowerLower) || (r === borrowerLower && p === lenderLower);
        });
        if (!alreadyConnected) {
          await api.asServiceRole.entities.Connection.create({
            requester_email: book.owner_email,
            requester_name: book.owner_name || '',
            recipient_email: borrower_email,
            recipient_name: borrowerName,
            status: 'accepted',
          });
        }
      }
    }

    return Response.json({ book: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});