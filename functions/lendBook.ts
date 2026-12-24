import { createClientFromRequest } from '../server/client.js';
import { personName, publicEmail } from "./shared/groups.ts";

// Owner-lend flow (mirrors borrowBook, but initiated by the book owner).
// Does everything server-side so the confirmation email ALWAYS fires:
//   1. marks the book checked_out
//   2. creates a LendingHistory record
//   3. creates in-app notifications for both parties
//   4. sends confirmation emails to borrower + lender (reliable, awaited)
//   5. auto-connects lender & borrower as friends
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, borrower_name, borrower_email, due_date } = await req.json();

    if (!book_id || !borrower_email) {
      return Response.json({ error: 'Missing required fields: book_id and borrower_email' }, { status: 400 });
    }

    const books = await api.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });

    // Only the owner may lend. Resolve the owner from the book, falling back to the library.
    let ownerEmail = book.owner_email;
    let ownerName = book.owner_name;
    let lib = null;
    if (book.library_id) {
      lib = await api.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
    }
    if (!ownerEmail && lib) {
      ownerEmail = lib.owner_email;
      ownerName = lib.owner_name;
    }
    if ((ownerEmail || '').toLowerCase() !== (user.email || '').toLowerCase() && user.role !== 'admin') {
      return Response.json({ error: 'Only the book owner can lend this book.' }, { status: 403 });
    }
    if (book.status === 'checked_out') {
      return Response.json({ error: 'This book is already checked out.' }, { status: 409 });
    }

    // Is the borrower already a Shelf member? If not, this is a guest loan —
    // the book is checked out to them and they get an emailed invite with a
    // secure link to confirm receipt (plus an invitation to create an account).
    const borrowerTrimmed = borrower_email.trim();
    const borrowerLower = borrowerTrimmed.toLowerCase();
    let isGuestLoan = false;
    try {
      const [exactMatch, lowerMatch] = await Promise.all([
        api.asServiceRole.entities.User.filter({ email: borrowerTrimmed }),
        borrowerTrimmed !== borrowerLower
          ? api.asServiceRole.entities.User.filter({ email: borrowerLower })
          : Promise.resolve([]),
      ]);
      isGuestLoan = exactMatch.length === 0 && lowerMatch.length === 0;
    } catch (e) {
      isGuestLoan = false;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const borrowerName = personName(borrower_name, borrower_email);

    // Backfill owner_email/owner_name onto the book if it was missing — this is what
    // previously broke notifications and the return flow.
    const updated = await api.asServiceRole.entities.Book.update(book_id, {
      status: 'checked_out',
      owner_email: ownerEmail || book.owner_email,
      owner_name: ownerName || book.owner_name,
      borrower_name: borrower_name || publicEmail(borrower_email),
      borrower_email: borrower_email,
      due_date: due_date || null,
      checked_out_date: todayStr,
      status_updated_at: new Date().toISOString(),
    });

    // Only create a LendingHistory record if there isn't an active one already.
    const activeHistory = await api.asServiceRole.entities.LendingHistory.filter({ book_id, status: 'out' });
    if (activeHistory.length === 0) {
      await api.asServiceRole.entities.LendingHistory.create({
        book_id,
        book_title: book.title,
        library_id: book.library_id,
        borrower_name: borrower_name || publicEmail(borrower_email),
        borrower_email: borrower_email,
        checked_out_date: todayStr,
        due_date: due_date || null,
        status: 'out',
      });
    }

    // In-app notifications for both parties.
    const dueText = due_date ? ` Due ${new Date(due_date).toLocaleDateString()}.` : '';
    const notifications = [
      {
        recipient_email: borrower_email,
        type: 'book_borrowed',
        title: 'You borrowed a book',
        message: `You borrowed "${book.title}" from ${ownerName || 'a friend'}.${dueText}`,
        book_id,
        book_title: book.title,
        read: false,
      },
    ];
    if (ownerEmail) {
      notifications.push({
        recipient_email: ownerEmail,
        type: 'book_lent',
        title: 'Your book was lent out',
        message: `You lent "${book.title}" to ${borrowerName}.${dueText}`,
        book_id,
        book_title: book.title,
        read: false,
      });
    }
    await api.asServiceRole.entities.Notification.bulkCreate(notifications);

    // Guest loan: the borrower isn't on Shelf yet. Create the record that holds
    // their receipt confirmation (distinct from the lender's handoff record),
    // then email them the loan details, a confirm-receipt link and an invite.
    if (isGuestLoan) {
      const confirmToken = `${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '')}`;
      try {
        await api.asServiceRole.entities.GuestLoan.create({
          book_id,
          book_title: book.title,
          book_author: book.author || null,
          library_id: book.library_id,
          owner_email: ownerEmail,
          owner_name: ownerName,
          guest_name: borrowerName,
          guest_email: borrowerTrimmed,
          due_date: due_date || null,
          status: 'invited',
          confirm_token: confirmToken,
          invited_at: new Date().toISOString(),
        });

        await api.functions.invoke('sendGuestLoanInvite', {
          book_title: book.title,
          book_author: book.author || null,
          guest_name: borrowerName,
          guest_email: borrowerTrimmed,
          lender_name: ownerName || 'your friend',
          due_date: due_date || null,
          token: confirmToken,
        }).catch((e) => console.error('sendGuestLoanInvite failed', e?.message));
      } catch (e) {
        console.error('Guest loan setup failed', e?.message);
      }
    }

    // Confirmation emails — reliable, awaited (not fire-and-forget).
    await api.functions.invoke('sendLoanConfirmations', {
      book_title: book.title,
      book_id: book.id,
      borrower_name: borrower_name || publicEmail(borrower_email),
      borrower_email: borrowerTrimmed,
      lender_name: ownerName || 'your friend',
      lender_email: ownerEmail,
      library_id: book.library_id,
      due_date: due_date || null,
      guest: isGuestLoan,
    }).catch((e) => console.error('sendLoanConfirmations failed', e?.message));

    // Lending implies trust — auto-connect lender & borrower (idempotent).
    if (ownerEmail && borrower_email) {
      const lenderLower = ownerEmail.toLowerCase();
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
            requester_email: ownerEmail,
            requester_name: ownerName || '',
            recipient_email: borrower_email,
            recipient_name: borrowerName,
            status: 'accepted',
          });
        }
      }
    }

    return Response.json({ book: updated, is_guest_loan: isGuestLoan });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});