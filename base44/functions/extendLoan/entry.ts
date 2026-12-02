import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { renderEmail, greeting, paragraph, bookCard, quote, strong, signoff, esc } from "../../shared/emailLayout.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

// Lender-initiated loan extension: the owner extends the borrower's due date
// directly, and the borrower is notified in-app and by email.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, new_due_date, note } = await req.json();
    if (!book_id || !new_due_date) {
      return Response.json({ error: 'Missing required fields: book_id and new_due_date' }, { status: 400 });
    }

    const books = await base44.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (book.status !== 'checked_out') {
      return Response.json({ error: 'This book is not currently lent out.' }, { status: 409 });
    }

    // Only the owner (or an admin) can extend the loan.
    let ownerEmail = book.owner_email;
    let ownerName = book.owner_name;
    if ((!ownerEmail || !ownerName) && book.library_id) {
      const lib = await base44.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
      if (lib) {
        ownerEmail = ownerEmail || lib.owner_email;
        ownerName = ownerName || lib.owner_name;
      }
    }
    if (ownerEmail !== user.email && user.role !== 'admin') {
      return Response.json({ error: 'Only the book owner can extend this loan.' }, { status: 403 });
    }

    const oldDueDate = book.due_date;
    const updated = await base44.asServiceRole.entities.Book.update(book_id, {
      due_date: new_due_date,
      status_updated_at: new Date().toISOString(),
    });

    // Keep the open lending history record in sync.
    const historyRecords = await base44.asServiceRole.entities.LendingHistory.filter({ book_id, status: 'out' });
    if (historyRecords[0]) {
      await base44.asServiceRole.entities.LendingHistory.update(historyRecords[0].id, { due_date: new_due_date });
    }

    const newDateFormatted = new Date(new_due_date).toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
    const trimmedNote = (note || '').trim();
    const wasText = oldDueDate ? new Date(oldDueDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '';
    const dueMeta = `New due date: <strong>${esc(newDateFormatted)}</strong>${wasText ? ` <span style="color:#6B6257;">(was ${esc(wasText)})</span>` : ''}`;

    // In-app notification for the borrower.
    if (book.borrower_email) {
      await base44.asServiceRole.entities.Notification.create({
        recipient_email: book.borrower_email,
        type: 'loan_extended',
        title: 'Loan extended',
        message: `${ownerName || 'The owner'} extended your loan of "${book.title}" until ${newDateFormatted}.${trimmedNote ? ` Note: "${trimmedNote}"` : ''}`,
        book_id,
        book_title: book.title,
        read: false,
      });

      // Email the borrower too.
      if (RESEND_API_KEY) {
        const html = renderEmail({
          preheader: `${ownerName || 'The owner'} extended your loan of "${book.title}" to ${newDateFormatted}.`,
          eyebrow: 'Loan extended',
          heading: 'More time to read!',
          bodyHtml:
            greeting(book.borrower_name) +
            paragraph(`${strong(ownerName || 'The owner')} extended your loan of this book.`) +
            bookCard({ title: book.title, author: book.author, cover: book.cover_image, metaHtml: [dueMeta] }) +
            (trimmedNote ? quote(trimmedNote, ownerName || undefined) : '') +
            signoff('Happy reading!'),
        });
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify({
            from: RESEND_FROM,
            to: book.borrower_email,
            subject: `Your loan of "${book.title}" was extended to ${newDateFormatted}`,
            html,
          }),
        }).catch((e) => console.error('Extension email failed', e?.message));
      }

      // Confirm the extension back to the lender (owner).
      if (RESEND_API_KEY && ownerEmail) {
        const lenderHtml = renderEmail({
          preheader: `${book.borrower_name || book.borrower_email} now has "${book.title}" until ${newDateFormatted}.`,
          eyebrow: 'Loan extended',
          heading: 'Loan extended',
          bodyHtml:
            greeting(ownerName) +
            paragraph(`You extended the loan of this book to ${esc(book.borrower_name || book.borrower_email)}.`) +
            bookCard({ title: book.title, author: book.author, cover: book.cover_image, metaHtml: [dueMeta] }) +
            (trimmedNote ? quote(trimmedNote, 'Your note') : ''),
        });
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify({
            from: RESEND_FROM,
            to: ownerEmail,
            subject: `You extended the loan of "${book.title}" to ${newDateFormatted}`,
            html: lenderHtml,
          }),
        }).catch((e) => console.error('Lender extension email failed', e?.message));
      }
    }

    return Response.json({ book: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});