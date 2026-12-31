import { admin, createClientFromRequest } from '../server/client.js';
import { say } from '../server/agent/lang.js';
import { paragraph, strong, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";
import { askForDeposit, depositForRequest, depositsEnabled, howKnown, notifyDeposit, sayKnown } from "./shared/deposits.ts";
import { personName, publicEmail } from "./shared/groups.ts";
import { dueDateNow } from "./shared/borrowRequests.ts";
import { loanFor, runsBook } from "./shared/household.ts";
import { arranged, canPickUp } from "./shared/handover.ts";
import { BUCKET, deletePhotos } from "./shared/handoverPhoto.ts";
import { expiredPickup } from "./shared/pickupLimit.ts";

// Owner responds to a borrow request. Two-step lending flow:
//   'approve'  — pending -> approved. Informs the borrower it's approved, but the
//                book stays on the shelf (NOT checked out yet). With deposit_amount,
//                the borrower is asked to save a card first (see shared/deposits.ts).
//                When they scanned the sticker in the book (in_hand), it is lent at once.
//   'handover' — approved -> lent. The owner physically hands the book over: marks
//                it checked_out, creates LendingHistory, notifications, emails,
//                and auto-connects the two as friends. The borrower can also say they
//                have the book, and then the owner is told.
//   'know'     — the owner says whether they know someone who joined with their link (howKnown in
//                shared/deposits.ts). Changes nothing about the request, and only the owner hears of it.
//   'reject'   — pending or approved -> rejected. Borrower is notified.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { request_id, action, note, deposit_amount, knows } = await req.json();
    if (!request_id || !['approve', 'reject', 'handover', 'know'].includes(action) || (action === 'know' && typeof knows !== 'boolean')) {
      return Response.json({ error: 'Missing or invalid request_id / action.' }, { status: 400 });
    }

    const lr = await api.asServiceRole.entities.LendingRequest.get(request_id).catch(() => null);
    if (!lr) return Response.json({ error: 'Request not found.' }, { status: 404 });

    // Cancelled because nobody picked it up, but they had: either can still say so.
    const late = action === 'handover' && expiredPickup(lr);
    if (late) lr.status = 'approved';

    const books = await api.asServiceRole.entities.Book.filter({ id: lr.book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });

    // Resolve owner (from request, book, or library) and authorize.
    let ownerEmail = lr.owner_email || book.owner_email;
    let ownerName = lr.owner_name || book.owner_name;
    let lib = null;
    if (book.library_id) {
      lib = await api.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
    }
    if (!ownerEmail && lib) {
      ownerEmail = lib.owner_email;
      ownerName = lib.owner_name;
    }
    const pickedUp = action === 'handover' && canPickUp(lr, user.email);
    const theirs = await runsBook(api.asServiceRole.entities, user, book, ownerEmail);
    if (!theirs && user.role !== 'admin' && !pickedUp) {
      return Response.json({ error: 'Only the book owner can respond to this request.' }, { status: 403 });
    }

    // On a shared shelf, whoever says yes takes over the loan (shared/household.ts).
    const takesOver = lr.status === 'pending' && theirs && (ownerEmail || '').toLowerCase() !== user.email.toLowerCase();
    if (takesOver && ['approve', 'know'].includes(action)) {
      ownerEmail = user.email;
      ownerName = user.full_name || ownerName;
    }

    // Asked as a reader nearby: with a yes, the borrower gets the owner's name instead of initials.
    if (lr.nearby && action === 'approve' && !takesOver) ownerName = book.owner_name || lib?.owner_name || ownerName;

    if (action === 'know') {
      const { entities } = api.asServiceRole;
      if ((ownerEmail || '').toLowerCase() !== user.email.toLowerCase()) return Response.json({ error: 'Only the book owner can respond to this request.' }, { status: 403 });
      if (['unsure', 'unknown', 'friend'].includes(await howKnown(entities, ownerEmail, lr.requester_email))) await sayKnown(entities, ownerEmail, lr.requester_email, knows);
      return Response.json({ known: await howKnown(entities, ownerEmail, lr.requester_email) });
    }

    const borrowerName = personName(lr.requester_name, lr.requester_email);
    let dueDate = dueDateNow(lr); // moved on when the answer comes after the day they asked for
    const dueText = () => dueDate ? ` Due ${new Date(dueDate).toLocaleDateString()}.` : '';

    // --- REJECT (allowed while pending or approved-but-not-handed-over) ---
    if (action === 'reject') {
      if (!['pending', 'approved'].includes(lr.status)) {
        return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
      }
      const rejectNote = (note || '').trim();
      await api.asServiceRole.entities.LendingRequest.update(request_id, { status: 'rejected', handover: null });
      await deletePhotos(admin.storage.from(BUCKET), [lr.handover?.photo]);
      if (depositsEnabled()) {
        const deposit = await depositForRequest(api.asServiceRole.entities, request_id);
        if (deposit) await api.asServiceRole.entities.Deposit.update(deposit.id, { status: 'cancelled' });
      }
      await api.asServiceRole.entities.Notification.create({
        recipient_email: lr.requester_email,
        type: 'borrow_rejected',
        title: lr.status === 'approved' ? 'Borrow request cancelled' : 'Borrow request declined',
        message: `${ownerName || 'The owner'} ${lr.status === 'approved' ? 'cancelled' : 'declined'} your request to borrow "${book.title}".${rejectNote ? ` Note: "${rejectNote}"` : ''}`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      });

      const who = ownerName || 'The owner';
      const alerted = await sendAlert(api, lr.requester_email, rejectNote ? 'request_declined_note' : 'request_declined',
        [who, book.title, ...(rejectNote ? [rejectNote] : [])], { key: `request_declined:${request_id}` });

      // Best-effort email so the borrower sees the reason even off-app.
      const rejectResendKey = Deno.env.get('RESEND_API_KEY');
      if (rejectResendKey && await alsoEmail(api, lr.requester_email, alerted)) {
        const { t, subjectLine, renderEmail, greeting, bookCard, quote } = emailKit(await emailLang(api, lr.requester_email, ownerEmail));
        const cancelled = lr.status === 'approved';
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${rejectResendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Shelf <hello@shelf.is>',
            to: [lr.requester_email],
            subject: subjectLine(t("Your request for \"{title}\" was declined", { title: book.title })),
            html: renderEmail({
              preheader: t(cancelled ? "{ownerName} cancelled your request to borrow \"{title}\"." : "{ownerName} declined your request to borrow \"{title}\".", { ownerName: ownerName || t("The owner"), title: book.title }),
              eyebrow: cancelled ? t("Request cancelled") : t("Request declined"),
              heading: cancelled ? t("Your borrow request was cancelled") : t("Your borrow request was declined"),
              bodyHtml:
                greeting(borrowerName) +
                paragraph(t(cancelled ? "{ownerName} cancelled your request to borrow this book." : "{ownerName} declined your request to borrow this book.", { ownerName: strong(ownerName || t("The owner")) })) +
                bookCard({ title: book.title, author: book.author, cover: book.cover_image }) +
                (rejectNote ? quote(rejectNote, ownerName || undefined) : '') +
                paragraph(t("There are plenty more books on your friends' shelves."), { muted: true, small: true }),
              footerNote: channelNote(t, alerted),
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

      // Asked for a deposit: the borrower hears about the approval and the card together.
      if (deposit_amount) {
        const asked = await askForDeposit(api, { request: { ...lr, due_date: dueDate }, book, lender: user, lenderEmail: ownerEmail, lenderName: ownerName, amount: deposit_amount });
        if (asked.error) return Response.json({ error: asked.error }, { status: asked.status });
        await api.asServiceRole.entities.LendingRequest.update(request_id, { status: 'approved', ...((takesOver || lr.nearby) && { owner_email: ownerEmail, owner_name: ownerName }), due_date: dueDate, approved_at: new Date().toISOString() });
        const ready = asked.deposit.status === 'saved'; // on the card they already saved
        await notifyDeposit(api, ready ? 'card_used' : 'card_needed', asked.deposit);
        if (!ready || !lr.in_hand) return Response.json({ status: 'approved', deposit_id: asked.deposit.id, card_ready: ready });
      } else await api.asServiceRole.entities.LendingRequest.update(request_id, { status: 'approved', ...((takesOver || lr.nearby) && { owner_email: ownerEmail, owner_name: ownerName }), due_date: dueDate, approved_at: new Date().toISOString() });

      // They scanned its sticker, so they have the book already: a yes lends it (homeStickers.ts).
      if (!lr.in_hand) {
        await api.asServiceRole.entities.Notification.create({
          recipient_email: lr.requester_email,
          type: 'borrow_approved',
          title: 'Your borrow request was approved',
          message: `${ownerName || 'The owner'} approved your request for "${book.title}". Arrange a time to pick it up!`,
          book_id: lr.book_id,
          book_title: book.title,
          read: false,
        });

        const alerted = await sendAlert(api, lr.requester_email, 'request_approved', [ownerName || 'The owner', book.title], {
          key: `request_approved:${request_id}`,
          recentText: (lang) => say(lang, "📗 {name} said yes to {title}! I'll tell you how to get it as soon as I hear from them. Or tell me a time and place that suits you, and I'll pass it on.", { name: ownerName || 'The owner', title: book.title }),
        });

        // Best-effort approval email to the borrower.
        const resendKey = Deno.env.get('RESEND_API_KEY');
        if (resendKey && await alsoEmail(api, lr.requester_email, alerted)) {
          const { t, subjectLine, formatDate, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, lr.requester_email, ownerEmail));
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: 'Shelf <notifications@shelf.is>',
              to: [lr.requester_email],
              subject: subjectLine(t("Approved: \"{title}\" is yours to borrow 📗", { title: book.title })),
              html: renderEmail({
                preheader: t("{ownerName} said yes. Arrange a time to pick up \"{title}\".", { ownerName: ownerName || t('The owner'), title: book.title }),
                eyebrow: t("Request approved"),
                heading: t("Good news: it’s a yes!"),
                bodyHtml:
                  greeting(borrowerName) +
                  paragraph(t("{ownerName} approved your request to borrow this book.", { ownerName: strong(ownerName || t('The owner')) })) +
                  bookCard({
                    title: book.title,
                    author: book.author,
                    cover: book.cover_image,
                    metaHtml: [dueDate ? t("Due {dueDate}", { dueDate: esc(formatDate(dueDate, { month: 'long', day: 'numeric', year: 'numeric' })) }) : ''],
                  }) +
                  paragraph(t("We'll tell you as soon as they say where to pick it up. You can also suggest a time and place to meet, on your Lending page.")),
                cta: { label: t("Go to my Lending page"), url: `${Deno.env.get('APP_URL') || 'https://shelf.is'}/dashboard?tab=lending` },
                footerNote: channelNote(t, alerted),
              }),
            }),
          }).catch((e) => console.error('Approval email failed', e?.message));
        }

        return Response.json({ status: 'approved' });
      }
      lr.status = 'approved';
    }

    // --- HANDOVER (step 2: the book is physically handed over) ---
    if (lr.status !== 'approved') {
      return Response.json({ error: 'This request must be approved before marking it as lent.' }, { status: 409 });
    }
    if (book.status === 'checked_out') {
      return Response.json({ error: 'This book is already checked out.' }, { status: 409 });
    }

    const found = depositsEnabled() ? await depositForRequest(api.asServiceRole.entities, request_id) : null;
    // The deposit was cancelled with the request, but their card is still there.
    if (late && found?.status === 'cancelled' && found.stripe_payment_method_id) found.status = 'saved';
    const deposit = found && found.status !== 'cancelled' ? found : null;
    if (deposit && deposit.status !== 'saved') {
      return Response.json({ error: `${borrowerName} hasn't saved a card for the deposit yet.` }, { status: 409 });
    }
    // A loan with a deposit always has a due date, so there is a day it counts as late.
    if (deposit) dueDate = dueDate || deposit.due_date;

    const todayStr = new Date().toISOString().split('T')[0];

    const loan = await loanFor(api.asServiceRole.entities, book, { email: ownerEmail, name: ownerName });
    const updated = await api.asServiceRole.entities.Book.update(lr.book_id, {
      status: 'checked_out',
      ...loan.on_book,
      borrower_name: lr.requester_name || publicEmail(lr.requester_email),
      borrower_email: lr.requester_email,
      due_date: dueDate,
      checked_out_date: todayStr,
      status_updated_at: new Date().toISOString(),
    });

    await api.asServiceRole.entities.LendingRequest.update(request_id, { status: 'lent', handover: null });
    await deletePhotos(admin.storage.from(BUCKET), [lr.handover?.photo]);
    if (deposit) await api.asServiceRole.entities.Deposit.update(deposit.id, { status: 'active' });

    const activeHistory = await api.asServiceRole.entities.LendingHistory.filter({ book_id: lr.book_id, status: 'out' });
    if (activeHistory.length === 0) {
      await api.asServiceRole.entities.LendingHistory.create({
        book_id: lr.book_id,
        book_title: book.title,
        library_id: loan.library_id,
        borrower_name: lr.requester_name || publicEmail(lr.requester_email),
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
        message: `You picked up "${book.title}" from ${ownerName || 'the owner'}.${dueText()}`,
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
        message: `You lent "${book.title}" to ${borrowerName}.${dueText()}`,
        book_id: lr.book_id,
        book_title: book.title,
        read: false,
      });
    }
    await api.asServiceRole.entities.Notification.bulkCreate(notifications);

    await api.asServiceRole.functions.invoke('sendLoanConfirmations', {
      book_title: book.title,
      book_id: lr.book_id,
      borrower_name: lr.requester_name || publicEmail(lr.requester_email),
      borrower_email: lr.requester_email,
      lender_name: ownerName || 'your friend',
      lender_email: ownerEmail,
      library_id: loan.library_id,
      due_date: dueDate,
    }).catch((e) => console.error('sendLoanConfirmations failed', e?.message));

    if (action === 'approve') await sendAlert(api, lr.requester_email, 'lent_in_hand', [ownerName || 'The owner', book.title], { key: `lent_in_hand:${request_id}` });
    if (pickedUp) await sendAlert(api, ownerEmail, 'picked_up', [borrowerName, book.title], { key: `picked_up:${request_id}` });

    // Auto-connect lender & borrower (idempotent). Not after a deposit: friends lend
    // without one, and one loan doesn't make a stranger a friend. Nor because only the borrower
    // says they have the book, or scanned its sticker: friends see each other's shelves and area.
    if (!deposit && !lr.in_hand && (!pickedUp || arranged(lr)) && ownerEmail && lr.requester_email) {
      const lenderLower = ownerEmail.toLowerCase();
      const borrowerLower = lr.requester_email.toLowerCase();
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
            recipient_email: lr.requester_email,
            recipient_name: borrowerName,
            status: 'accepted',
          });
        } else if (alreadyConnected.status === 'pending') {
          await api.asServiceRole.entities.Connection.update(alreadyConnected.id, { status: 'accepted' });
        }
      }
    }

    // Someone who picked it up doesn't get the owner's whole record of the book.
    return Response.json({ status: 'lent', ...(pickedUp ? { due_date: dueDate } : { book: updated }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});