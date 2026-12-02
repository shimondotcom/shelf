import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { renderEmail, greeting, paragraph, bookCard, quote, strong, esc } from "../../shared/emailLayout.ts";

// Owner responds to a borrow request. Two-step lending flow:
//   'approve'  — pending -> approved. Informs the borrower it's approved, but the
//                book stays on the shelf (NOT checked out yet).
//   'handover' — approved -> lent. The owner physically hands the book over: marks
//                it checked_out, creates LendingHistory, notifications, emails,
//                and auto-connects the two as friends.
//   'reject'   — pending or approved -> rejected. Borrower is notified.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { request_id, action, note } = await req.json();
    if (!request_id || !['approve', 'reject', 'handover'].includes(action)) {
      return Response.json({ error: 'Missing or invalid request_id / action.' }, { status: 400 });
    }

    const lr = await base44.asServiceRole.entities.LendingRequest.get(request_id).catch(() => null);
    if (!lr) return Response.json({ error: 'Request not found.' }, { status: 404 });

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

    const borrowerName = lr.requester_name || lr.requester_email;
    const dueDate = lr.due_date || null;
    const dueText = dueDate ? ` Due ${new Date(dueDate).toLocaleDateString()}.` : '';

    // --- REJECT (allowed while pending or approved-but-not-handed-over) ---
    if (action === 'reject') {
      if (!['pending', 'approved'].includes(lr.status)) {
        return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
      }
      const rejectNote = (note || '').trim();
      await base44.asServiceRole.entities.LendingRequest.update(request_id, { status: 'rejected' });
      await base44.asServiceRole.entities.Notification.create({
        recipient_email: lr.requester_email,
        type: 'borrow_rejected',
        title: lr.status === 'approved' ? 'Borrow request cancelled' : 'Borrow request declined',
        message: `${ownerName || 'The owner'} ${lr.status === 'approved' ? 'cancelled' : 'declined'} your request to borrow "${book.title}".${rejectNote ? ` Note: "${rejectNote}"` : ''}`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      });

      // Best-effort email so the borrower sees the reason even off-app.
      const rejectResendKey = Deno.env.get('RESEND_API_KEY');
      if (rejectResendKey && lr.requester_email) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${rejectResendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Shelf <hello@shelf.is>',
            to: [lr.requester_email],
            subject: `Your request for "${book.title}" was declined`,
            html: renderEmail({
              preheader: `${ownerName || 'The owner'} ${lr.status === 'approved' ? 'cancelled' : 'declined'} your request to borrow "${book.title}".`,
              eyebrow: lr.status === 'approved' ? 'Request cancelled' : 'Request declined',
              heading: lr.status === 'approved' ? 'Your borrow request was cancelled' : 'Your borrow request was declined',
              bodyHtml:
                greeting(borrowerName) +
                paragraph(`${strong(ownerName || 'The owner')} ${lr.status === 'approved' ? 'cancelled' : 'declined'} your request to borrow this book.`) +
                bookCard({ title: book.title, author: book.author, cover: book.cover_image }) +
                (rejectNote ? quote(rejectNote, ownerName || undefined) : '') +
                paragraph(`There are plenty more books on your friends' shelves.`, { muted: true, small: true }),
            }),
          }),
        }).catch((e) => console.error('Rejection email failed', e?.message));
      }

      return Response.json({ status: 'rejected' });
    }

    // --- APPROVE (step 1: inform the borrower; book is NOT checked out yet) ---
    if (action === 'approve') {
      if (lr.status !== 'pending') {
        return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
      }
      if (book.status === 'checked_out') {
        return Response.json({ error: 'This book is already checked out.' }, { status: 409 });
      }

      await base44.asServiceRole.entities.LendingRequest.update(request_id, { status: 'approved' });

      await base44.asServiceRole.entities.Notification.create({
        recipient_email: lr.requester_email,
        type: 'borrow_approved',
        title: 'Your borrow request was approved',
        message: `${ownerName || 'The owner'} approved your request for "${book.title}". Arrange a time to pick it up!`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      });

      // Best-effort approval email to the borrower.
      const resendKey = Deno.env.get('RESEND_API_KEY');
      if (resendKey && lr.requester_email) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Shelf <notifications@shelf.is>',
            to: [lr.requester_email],
            subject: `Approved: "${book.title}" is yours to borrow 📗`,
            html: renderEmail({
              preheader: `${ownerName || 'The owner'} said yes. Arrange a time to pick up "${book.title}".`,
              eyebrow: 'Request approved',
              heading: 'Good news: it’s a yes!',
              bodyHtml:
                greeting(borrowerName) +
                paragraph(`${strong(ownerName || 'The owner')} approved your request to borrow this book.`) +
                bookCard({
                  title: book.title,
                  author: book.author,
                  cover: book.cover_image,
                  metaHtml: [dueDate ? `Due ${esc(new Date(dueDate).toLocaleDateString())}` : ''],
                }) +
                paragraph(`Reach out to arrange a time to pick it up. Once it's in your hands, they'll mark it as lent and your loan officially begins.`),
            }),
          }),
        }).catch((e) => console.error('Approval email failed', e?.message));
      }

      return Response.json({ status: 'approved' });
    }

    // --- HANDOVER (step 2: the book is physically handed over) ---
    if (lr.status !== 'approved') {
      return Response.json({ error: 'This request must be approved before marking it as lent.' }, { status: 409 });
    }
    if (book.status === 'checked_out') {
      return Response.json({ error: 'This book is already checked out.' }, { status: 409 });
    }

    const todayStr = new Date().toISOString().split('T')[0];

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

    await base44.asServiceRole.entities.LendingRequest.update(request_id, { status: 'lent' });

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

    const notifications = [
      {
        recipient_email: lr.requester_email,
        type: 'book_borrowed',
        title: 'You borrowed a book',
        message: `You picked up "${book.title}" from ${ownerName || 'the owner'}.${dueText}`,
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
        message: `You lent "${book.title}" to ${borrowerName}.${dueText}`,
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

    return Response.json({ status: 'lent', book: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});