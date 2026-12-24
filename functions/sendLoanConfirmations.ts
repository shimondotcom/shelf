import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendEmail({ to, subject, html }) {
  if (!hasInbox(to)) return null; // joined over WhatsApp, no email
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to,
      subject,
      html,
    }),
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { book_title, borrower_name, borrower_email, library_id, due_date, book_id, guest } = await req.json();

    const dueDateIn = (formatDate) => due_date
      ? formatDate(due_date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
      : null;

    // Look up lender from library
    let lenderEmail = null;
    let ownerName = null;
    if (library_id) {
      const lib = await api.asServiceRole.entities.Library.get(library_id);
      if (lib) {
        lenderEmail = lib.owner_email;
        ownerName = lib.owner_name;
      }
    }

    // Email to borrower — a guest borrower gets the richer invite email from
    // sendGuestLoanInvite instead (it carries the confirm-receipt link), so skip
    // them here to avoid emailing them twice.
    if (!guest) {
      const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = emailKit(await emailLang(api, borrower_email, lenderEmail));
      const lenderName = ownerName || t("your friend");
      const dueDateFormatted = dueDateIn(formatDate);
      await sendEmail({
        to: borrower_email,
        subject: subjectLine(t("You've borrowed \"{bookTitle}\" 📚", { bookTitle: book_title })),
        html: renderEmail({
          preheader: t("You borrowed \"{bookTitle}\" from {lenderName}.", { bookTitle: book_title, lenderName }) +
            (dueDateFormatted ? ` ${t("Due back {dueDate}.", { dueDate: dueDateFormatted })}` : ''),
          eyebrow: t("Loan confirmed"),
          heading: t("Enjoy the read!"),
          bodyHtml:
            greeting(borrower_name) +
            paragraph(t("You've successfully borrowed this book from {lenderName}.", { lenderName: esc(lenderName) })) +
            bookCard({
              title: book_title,
              metaHtml: [
                t("Lent by <strong>{lenderName}</strong>", { lenderName: esc(lenderName) }),
                dueDateFormatted ? t("Please return by <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }) : '',
              ],
            }) +
            paragraph(t("If you need more time, you can request an extension from your dashboard, or just reach out to {lenderName} to arrange one.", { lenderName: esc(lenderName) })) +
            signoff(t("Happy reading!")),
        }),
      });
    }

    // Email to lender
    if (lenderEmail) {
      const { t, subjectLine, formatDate, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, lenderEmail));
      const lenderName = ownerName || t("your friend");
      const dueDateFormatted = dueDateIn(formatDate);
      await sendEmail({
        to: lenderEmail,
        subject: subjectLine(t("\"{bookTitle}\" has been lent to {borrowerName}", { bookTitle: book_title, borrowerName: borrower_name || borrower_email })),
        html: renderEmail({
          preheader: t("You lent \"{bookTitle}\" to {borrowerName}.", { bookTitle: book_title, borrowerName: borrower_name || borrower_email }) +
            (dueDateFormatted ? ` ${t("Due back {dueDate}.", { dueDate: dueDateFormatted })}` : ''),
          eyebrow: t("Book lent"),
          heading: t("Your book is out in the world"),
          bodyHtml:
            greeting(lenderName) +
            paragraph(t("You've lent this book to {borrowerName} ({borrowerEmail}).", { borrowerName: esc(borrower_name || borrower_email), borrowerEmail: esc(borrower_email) })) +
            bookCard({
              title: book_title,
              metaHtml: [
                t("Borrowed by <strong>{borrowerName}</strong>", { borrowerName: esc(borrower_name || borrower_email) }),
                dueDateFormatted ? t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }) : '',
              ],
            }) +
            paragraph(t("We'll send you both a reminder as the due date approaches.")),
        }),
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});