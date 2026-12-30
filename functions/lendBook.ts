import { createClientFromRequest } from '../server/client.js';
import { normEmail, personName, publicEmail } from "./shared/groups.ts";
import { lendAs, runsBook } from "./shared/household.ts";
import { requestFriend } from "./shared/friends.ts";
import { fullNumber, loanInvite, newGuestEmail, newLoanCode } from "./shared/loanLinks.ts";
import { userLang } from "./shared/emailLanguage.ts";
import { deweyEnabled } from "./shared/whatsapp.ts";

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

    const { book_id, borrower_name, borrower_phone, due_date, ...body } = await req.json();
    // By phone number: lent to a placeholder until they confirm in WhatsApp (loanLinks.ts).
    const byPhone = !body.borrower_email && !!borrower_phone;
    let phone = null;
    if (byPhone) {
      if (!deweyEnabled()) return Response.json({ error: 'WhatsApp is not available for this account.' }, { status: 400 });
      const mine = (await api.asServiceRole.entities.WhatsappLink.filter({ user_id: user.id })).map((l) => l.phone);
      phone = fullNumber(borrower_phone, mine[0] || user.phone_number);
      if (!phone) return Response.json({ error: "That number doesn't look right. Start it with + and the country code." }, { status: 400 });
      if (mine.includes(phone)) return Response.json({ error: "That's your own number." }, { status: 400 });
    }
    const borrower_email = byPhone ? newGuestEmail() : body.borrower_email;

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
    if (!(await runsBook(api.asServiceRole.entities, user, book, ownerEmail)) && user.role !== 'admin') {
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
    let isGuestLoan = byPhone;
    let invite = null;
    if (!byPhone) try {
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
    if (!ownerName && normEmail(ownerEmail) === normEmail(user.email)) ownerName = user.full_name;
    // On a shared shelf the loan is with whoever lends the book.
    const loan = await lendAs(api.asServiceRole.entities, user, book, { email: ownerEmail, name: ownerName });
    [ownerEmail, ownerName] = [loan.email, loan.name];
    const updated = await api.asServiceRole.entities.Book.update(book_id, {
      status: 'checked_out',
      ...loan.on_book,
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
        library_id: loan.library_id,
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
      !byPhone && {
        recipient_email: borrower_email,
        type: 'book_borrowed',
        title: 'You borrowed a book',
        message: `You borrowed "${book.title}" from ${ownerName || 'a friend'}.${dueText}`,
        book_id,
        book_title: book.title,
        read: false,
      },
    ].filter(Boolean);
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
        const loanRow = await api.asServiceRole.entities.GuestLoan.create({
          book_id,
          book_title: book.title,
          book_author: book.author || null,
          library_id: loan.library_id,
          owner_email: ownerEmail,
          owner_name: ownerName,
          guest_name: byPhone ? borrower_name || '' : borrowerName,
          guest_email: borrowerTrimmed,
          due_date: due_date || null,
          status: 'invited',
          claim_code: newLoanCode(),
          ...(byPhone && { guest_phone: phone }),
          confirm_token: confirmToken,
          invited_at: new Date().toISOString(),
        });

        // The lender sends the link themselves.
        if (byPhone) invite = loanInvite(loanRow, user.agent_state?.lang || userLang(user));
        else await api.functions.invoke('sendGuestLoanInvite', {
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
      library_id: loan.library_id,
      due_date: due_date || null,
      guest: isGuestLoan,
    }).catch((e) => console.error('sendLoanConfirmations failed', e?.message));

    // Lending to someone asks them to be friends too. They have to accept: otherwise lending a
    // book to any address would open that person's shelf.
    if (!byPhone && ownerEmail && ownerEmail.toLowerCase() !== borrowerLower) {
      await requestFriend(api, { email: ownerEmail, full_name: ownerName || '' }, { email: borrowerTrimmed, full_name: borrower_name || '' }, { asked_by_email: true })
        .catch((e) => console.error('friend request failed', e?.message));
    }

    return Response.json({ book: updated, is_guest_loan: isGuestLoan, ...(invite && { invite }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});