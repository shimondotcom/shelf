import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";
import { depositNote } from "./shared/deposits.ts";
import { personName } from "./shared/groups.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const lendingUrl = `${Deno.env.get("APP_URL") || "https://shelf.is"}/dashboard?tab=lending`;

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

    // What a deposit is looked up by: the book, and who has it.
    const loan = { id: book_id, borrower_email, due_date };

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

    const [book] = book_id ? await api.asServiceRole.entities.Book.filter({ id: book_id }) : [];
    const card = { title: book_title, author: book?.author, cover: book?.cover_image };

    // Email to borrower — a guest borrower gets the richer invite email from
    // sendGuestLoanInvite instead (it carries the confirm-receipt link), so skip
    // them here to avoid emailing them twice.
    if (!guest) {
      const kit = emailKit(await emailLang(api, borrower_email, lenderEmail));
      const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = kit;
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
              ...card,
              metaHtml: [
                t("Lent by <strong>{lenderName}</strong>", { lenderName: esc(lenderName) }),
                dueDateFormatted ? t("Please return by <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }) : '',
              ],
            }) +
            await depositNote(api, loan, 'borrower', kit) +
            paragraph(t("If you need more time, you can request an extension on your Lending page, or just reach out to {lenderName} to arrange one.", { lenderName: esc(lenderName) })),
          cta: { label: t("View my borrowed books"), url: lendingUrl },
          afterCtaHtml: signoff(t("Happy reading!")),
        }),
      });
    }

    // Email to lender
    if (lenderEmail) {
      const kit = emailKit(await emailLang(api, lenderEmail));
      const { t, subjectLine, formatDate, renderEmail, greeting, bookCard } = kit;
      const lenderName = ownerName || t("your friend");
      const dueDateFormatted = dueDateIn(formatDate);
      await sendEmail({
        to: lenderEmail,
        subject: subjectLine(t("\"{bookTitle}\" has been lent to {borrowerName}", { bookTitle: book_title, borrowerName: personName(borrower_name, borrower_email, t) })),
        html: renderEmail({
          preheader: t("You lent \"{bookTitle}\" to {borrowerName}.", { bookTitle: book_title, borrowerName: personName(borrower_name, borrower_email, t) }) +
            (dueDateFormatted ? ` ${t("Due back {dueDate}.", { dueDate: dueDateFormatted })}` : ''),
          eyebrow: t("Book lent"),
          heading: t("Your book is out in the world"),
          bodyHtml:
            greeting(lenderName) +
            paragraph(hasInbox(borrower_email)
              ? t("You've lent this book to {borrowerName} ({borrowerEmail}).", { borrowerName: esc(personName(borrower_name, borrower_email, t)), borrowerEmail: esc(borrower_email) })
              : t("You've lent this book to {borrowerName}.", { borrowerName: esc(borrower_name || t("a friend")) })) +
            bookCard({
              ...card,
              metaHtml: [
                t("Borrowed by <strong>{borrowerName}</strong>", { borrowerName: esc(personName(borrower_name, borrower_email, t)) }),
                dueDateFormatted ? t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }) : '',
              ],
            }) +
            await depositNote(api, loan, 'lender', kit) +
            (dueDateFormatted ? paragraph(t("We'll send you both a reminder as the due date approaches.")) : ''),
          cta: { label: t("View my lent books"), url: lendingUrl },
        }),
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});