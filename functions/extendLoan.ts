import { createClientFromRequest } from '../server/client.js';
import { paragraph, strong, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { alertDate, hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { lenderOf, runsBook } from "./shared/household.ts";
import { personName } from "./shared/groups.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

// Lender-initiated loan extension: the owner extends the borrower's due date
// directly, and the borrower is notified in-app and by email.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, new_due_date, note } = await req.json();
    if (!book_id || !new_due_date) {
      return Response.json({ error: 'Missing required fields: book_id and new_due_date' }, { status: 400 });
    }

    const books = await api.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (book.status !== 'checked_out') {
      return Response.json({ error: 'This book is not currently lent out.' }, { status: 409 });
    }

    // Only the owner (or an admin) can extend the loan.
    let ownerEmail = lenderOf(book);
    let ownerName = book.owner_name;
    if ((!ownerEmail || !ownerName) && book.library_id) {
      const lib = await api.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
      if (lib) {
        ownerEmail = ownerEmail || lib.owner_email;
        ownerName = ownerName || lib.owner_name;
      }
    }
    if (!(await runsBook(api.asServiceRole.entities, user, book, book.owner_email || ownerEmail)) && user.role !== 'admin') {
      return Response.json({ error: 'Only the book owner can extend this loan.' }, { status: 403 });
    }

    const oldDueDate = book.due_date;
    const updated = await api.asServiceRole.entities.Book.update(book_id, {
      due_date: new_due_date,
      status_updated_at: new Date().toISOString(),
    });

    // Keep the open lending history record in sync.
    const historyRecords = await api.asServiceRole.entities.LendingHistory.filter({ book_id, status: 'out' });
    if (historyRecords[0]) {
      await api.asServiceRole.entities.LendingHistory.update(historyRecords[0].id, { due_date: new_due_date });
    }

    const newDateFormatted = new Date(new_due_date).toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
    const trimmedNote = (note || '').trim();
    // "New due date: … (was …)", in the language of the person being emailed.
    const dueMeta = ({ t, formatDate }) => {
      const newDate = esc(formatDate(new_due_date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
      const oldDate = oldDueDate ? esc(formatDate(oldDueDate, { month: 'long', day: 'numeric' })) : '';
      return t("New due date: <strong>{newDate}</strong>", { newDate }) +
        (oldDate ? ` <span style="color:#6B6257;">${t("(was {oldDate})", { oldDate })}</span>` : '');
    };

    // A request for more time on this loan is answered by this.
    const asked = await api.asServiceRole.entities.ExtensionRequest.filter({ book_id, status: 'pending' });
    for (const r of asked) await api.asServiceRole.entities.ExtensionRequest.update(r.id, { status: 'approved' });

    if (book.borrower_email) {
      await sendAlert(api, book.borrower_email, 'extension_approved', (lang) => [ownerName || 'The owner', book.title, alertDate(new_due_date, lang)], { key: `extended:${book_id}:${new_due_date}` });
    }

    // In-app notification for the borrower.
    if (book.borrower_email) {
      await api.asServiceRole.entities.Notification.create({
        recipient_email: book.borrower_email,
        type: 'loan_extended',
        title: 'Loan extended',
        message: `${ownerName || 'The owner'} extended your loan of "${book.title}" until ${newDateFormatted}.${trimmedNote ? ` Note: "${trimmedNote}"` : ''}`,
        book_id,
        book_title: book.title,
        read: false,
      });

      // Email the borrower too.
      if (RESEND_API_KEY && hasInbox(book.borrower_email)) {
        const kit = emailKit(await emailLang(api, book.borrower_email, ownerEmail));
        const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, quote, signoff } = kit;
        const newDate = formatDate(new_due_date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const html = renderEmail({
          preheader: t("{ownerName} extended your loan of \"{title}\" to {newDate}.", { ownerName: ownerName || t('The owner'), title: book.title, newDate }),
          eyebrow: t("Loan extended"),
          heading: t("More time to read!"),
          bodyHtml:
            greeting(book.borrower_name) +
            paragraph(t("{ownerName} extended your loan of this book.", { ownerName: strong(ownerName || t('The owner')) })) +
            bookCard({ title: book.title, author: book.author, cover: book.cover_image, metaHtml: [dueMeta(kit)] }) +
            (trimmedNote ? quote(trimmedNote, ownerName || undefined) : '') +
            signoff(t("Happy reading!")),
        });
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify({
            from: RESEND_FROM,
            to: book.borrower_email,
            subject: subjectLine(t("Your loan of \"{title}\" was extended to {newDate}", { title: book.title, newDate })),
            html,
          }),
        }).catch((e) => console.error('Extension email failed', e?.message));
      }

      // Confirm the extension back to the lender (owner).
      if (RESEND_API_KEY && hasInbox(ownerEmail)) {
        const kit = emailKit(await emailLang(api, ownerEmail));
        const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, quote } = kit;
        const newDate = formatDate(new_due_date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const lenderHtml = renderEmail({
          preheader: t("{borrowerName} now has \"{title}\" until {newDate}.", { borrowerName: personName(book.borrower_name, book.borrower_email, t), title: book.title, newDate }),
          eyebrow: t("Loan extended"),
          heading: t("Loan extended"),
          bodyHtml:
            greeting(ownerName) +
            paragraph(t("You extended the loan of this book to {borrowerName}.", { borrowerName: esc(personName(book.borrower_name, book.borrower_email, t)) })) +
            bookCard({ title: book.title, author: book.author, cover: book.cover_image, metaHtml: [dueMeta(kit)] }) +
            (trimmedNote ? quote(trimmedNote, t("Your note")) : ''),
        });
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify({
            from: RESEND_FROM,
            to: ownerEmail,
            subject: subjectLine(t("You extended the loan of \"{title}\" to {newDate}", { title: book.title, newDate })),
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