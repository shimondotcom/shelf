import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Owner responds to a pending borrow request: 'approve' or 'reject'.
// On approve, the book is actually checked out (mirrors lendBook: status change,
// LendingHistory, in-app notifications, confirmation emails, auto-friend).
// On reject, the request is marked rejected and the borrower is notified.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { request_id, action } = await req.json();
    if (!request_id || !['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'Missing or invalid request_id / action.' }, { status: 400 });
    }

    const lr = await base44.asServiceRole.entities.LendingRequest.get(request_id).catch(() => null);
    if (!lr) return Response.json({ error: 'Request not found.' }, { status: 404 });
    if (lr.status !== 'pending') {
      return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
    }

    const books = await base44.asServiceRole.entities.Book.filter({ id: lr.book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });

    // Resolve owner (from request, book, or library) and authorize.
    let ownerEmail = lr.owner_email || book.owner_email;
    let ownerName = lr.owner_name || book.owner_name;
    let lib = null;
    if (book.library_id) {
      lib = await base44.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
    }
    if (!ownerEmail && lib) {
      ownerEmail = lib.owner_email;
      ownerName = lib.owner_name;
    }
    if ((ownerEmail || '').toLowerCase() !== (user.email || '').toLowerCase() && user.role !== 'admin') {
      return Response.json({ error: 'Only the book owner can respond to this request.' }, { status: 403 });
    }

    // --- REJECT ---
    if (action === 'reject') {
      await base44.asServiceRole.entities.LendingRequest.update(request_id, { status: 'rejected' });
      await base44.asServiceRole.entities.Notification.create({
        recipient_email: lr.requester_email,
        type: 'borrow_rejected',
        title: 'Borrow request declined',
        message: `${ownerName || 'The owner'} declined your request to borrow "${book.title}".`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      });
      return Response.json({ status: 'rejected' });
    }

    // --- APPROVE ---
    if (book.status === 'checked_out') {
      return Response.json({ error: 'This book is already checked out.' }, { status: 409 });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const dueDate = lr.due_date || null;
    const borrowerName = lr.requester_name || lr.requester_email;

    const updated = await base44.asServiceRole.entities.Book.update(lr.book_id, {
      status: 'checked_out',
      owner_email: ownerEmail || book.owner_email,
      owner_name: ownerName || book.owner_name,
      borrower_name: borrowerName,
      borrower_email: lr.requester_email,
      due_date: dueDate,
      checked_out_date: todayStr,
      status_updated_at: new Date().toISOString(),
    });

    await base44.asServiceRole.entities.LendingRequest.update(request_id, { status: 'approved' });

    const activeHistory = await base44.asServiceRole.entities.LendingHistory.filter({ book_id: lr.book_id, status: 'out' });
    if (activeHistory.length === 0) {
      await base44.asServiceRole.entities.LendingHistory.create({
        book_id: lr.book_id,
        book_title: book.title,
        library_id: book.library_id,
        borrower_name: borrowerName,
        borrower_email: lr.requester_email,
        checked_out_date: todayStr,
        due_date: dueDate,
        status: 'out',
      });
    }

    const dueText = dueDate ? ` Due ${new Date(dueDate).toLocaleDateString()}.` : '';
    const notifications = [
      {
        recipient_email: lr.requester_email,
        type: 'book_borrowed',
        title: 'Your borrow request was approved',
        message: `${ownerName || 'The owner'} approved your request — you borrowed "${book.title}".${dueText}`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      },
    ];
    if (ownerEmail) {
      notifications.push({
        recipient_email: ownerEmail,
        type: 'book_lent',
        title: 'Your book was lent out',
        message: `You approved ${borrowerName}'s request and lent "${book.title}".${dueText}`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      });
    }
    await base44.asServiceRole.entities.Notification.bulkCreate(notifications);

    await base44.asServiceRole.functions.invoke('sendLoanConfirmations', {
      book_title: book.title,
      book_id: lr.book_id,
      borrower_name: borrowerName,
      borrower_email: lr.requester_email,
      lender_name: ownerName || 'your friend',
      lender_email: ownerEmail,
      library_id: book.library_id,
      due_date: dueDate,
    }).catch((e) => console.error('sendLoanConfirmations failed', e?.message));

    // Auto-connect lender & borrower (idempotent).
    if (ownerEmail && lr.requester_email) {
      const lenderLower = ownerEmail.toLowerCase();
      const borrowerLower = lr.requester_email.toLowerCase();
      if (lenderLower !== borrowerLower) {
        const allConnections = await base44.asServiceRole.entities.Connection.list('-created_date', 1000);
        const alreadyConnected = allConnections.find(c => {
          const r = (c.requester_email || '').toLowerCase();
          const p = (c.recipient_email || '').toLowerCase();
          return (r === lenderLower && p === borrowerLower) || (r === borrowerLower && p === lenderLower);
        });
        if (!alreadyConnected) {
          await base44.asServiceRole.entities.Connection.create({
            requester_email: ownerEmail,
            requester_name: ownerName || '',
            recipient_email: lr.requester_email,
            recipient_name: borrowerName,
            status: 'accepted',
          });
        }
      }
    }

    return Response.json({ status: 'approved', book: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});