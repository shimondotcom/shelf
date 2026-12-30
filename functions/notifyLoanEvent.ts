import { createClientFromRequest } from '../server/client.js';
import { lenderOf, runsBook } from "./shared/household.ts";
import { personName } from "./shared/groups.ts";
import { closeGuestLoans } from "./shared/loanLinks.ts";

// Creates in-app notifications for borrow/lend or return events for both parties.
// event: 'lent' (owner checked a book out to someone) or 'returned'
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { event, book_id, borrower_email: borrower } = await req.json();

    if (!event || !book_id) {
      return Response.json({ error: 'Missing required fields: event and book_id' }, { status: 400 });
    }

    // Only the owner, about someone who really borrowed this book; the rest comes from the records.
    const norm = (email) => (email || '').trim().toLowerCase();
    const book = await api.asServiceRole.entities.Book.get(book_id).catch(() => null);
    if (!(await runsBook(api.asServiceRole.entities, user, book))) {
      return Response.json({ error: 'Only the book owner can do this.' }, { status: 403 });
    }
    const loan = (await api.asServiceRole.entities.LendingHistory.filter({ book_id }))
      .find((h) => norm(h.borrower_email) === norm(borrower));
    if (!loan) return Response.json({ error: 'Loan not found' }, { status: 404 });
    const { borrower_name, borrower_email, due_date } = loan;
    const { title: book_title } = book;
    // A returned book doesn't say who lent it anymore, but the loan is kept with their shelf.
    const shelf = event === 'returned' ? await api.asServiceRole.entities.Library.get(loan.library_id).catch(() => null) : null;
    const owner_email = shelf && await runsBook(api.asServiceRole.entities, user, book, shelf.owner_email) ? shelf.owner_email : lenderOf(book);
    const owner_name = user.full_name;

    const dueText = due_date ? ` Due ${new Date(due_date).toLocaleDateString()}.` : '';
    const borrowerLabel = personName(borrower_name, borrower_email) || 'someone';
    const ownerLabel = owner_name || 'a friend';
    const notifications = [];

    if (event === 'lent') {
      if (borrower_email) {
        notifications.push({
          recipient_email: borrower_email,
          type: 'book_borrowed',
          title: 'You borrowed a book',
          message: `You borrowed "${book_title}" from ${ownerLabel}.${dueText}`,
          book_id, book_title, read: false,
        });
      }
      if (owner_email) {
        notifications.push({
          recipient_email: owner_email,
          type: 'book_lent',
          title: 'Your book was lent out',
          message: `You lent "${book_title}" to ${borrowerLabel}.${dueText}`,
          book_id, book_title, read: false,
        });
      }
    } else if (event === 'returned') {
      if (book.status !== 'checked_out') await closeGuestLoans(api.asServiceRole.entities, book_id);
      if (borrower_email) {
        notifications.push({
          recipient_email: borrower_email,
          type: 'book_returned_borrower',
          title: 'Book returned',
          message: `You returned "${book_title}" to ${ownerLabel}.`,
          book_id, book_title, read: false,
        });
      }
      if (owner_email) {
        notifications.push({
          recipient_email: owner_email,
          type: 'book_returned_lender',
          title: 'Your book was returned',
          message: `${borrowerLabel} returned "${book_title}".`,
          book_id, book_title,
          borrower_email, borrower_name: borrowerLabel,
          read: false,
        });
      }
    }

    if (notifications.length > 0) {
      await api.asServiceRole.entities.Notification.bulkCreate(notifications);
    }

    return Response.json({ created: notifications.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});