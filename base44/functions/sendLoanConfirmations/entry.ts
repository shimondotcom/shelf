import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, greeting, paragraph, bookCard, signoff, esc } from "../../shared/emailLayout.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendEmail({ to, subject, html }) {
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
    const base44 = createClientFromRequest(req);
    const { book_title, borrower_name, borrower_email, library_id, due_date, book_id, guest } = await req.json();

    const dueDateFormatted = due_date
      ? new Date(due_date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
      : null;

    // Look up lender from library
    let lenderEmail = null;
    let lenderName = "your friend";
    if (library_id) {
      const lib = await base44.asServiceRole.entities.Library.get(library_id);
      if (lib) {
        lenderEmail = lib.owner_email;
        lenderName = lib.owner_name || lenderName;
      }
    }

    // Email to borrower — a guest borrower gets the richer invite email from
    // sendGuestLoanInvite instead (it carries the confirm-receipt link), so skip
    // them here to avoid emailing them twice.
    if (!guest) await sendEmail({
      to: borrower_email,
      subject: `You've borrowed "${book_title}" 📚`,
      html: renderEmail({
        preheader: `You borrowed "${book_title}" from ${lenderName}.${dueDateFormatted ? ` Due back ${dueDateFormatted}.` : ''}`,
        eyebrow: 'Loan confirmed',
        heading: 'Enjoy the read!',
        bodyHtml:
          greeting(borrower_name) +
          paragraph(`You've successfully borrowed this book from ${esc(lenderName)}.`) +
          bookCard({
            title: book_title,
            metaHtml: [
              `Lent by <strong>${esc(lenderName)}</strong>`,
              dueDateFormatted ? `Please return by <strong>${esc(dueDateFormatted)}</strong>` : '',
            ],
          }) +
          paragraph(`If you need more time, you can request an extension from your dashboard, or just reach out to ${esc(lenderName)} to arrange one.`) +
          signoff('Happy reading!'),
      }),
    });

    // Email to lender
    if (lenderEmail) {
      await sendEmail({
        to: lenderEmail,
        subject: `"${book_title}" has been lent to ${borrower_name || borrower_email}`,
        html: renderEmail({
          preheader: `You lent "${book_title}" to ${borrower_name || borrower_email}.${dueDateFormatted ? ` Due back ${dueDateFormatted}.` : ''}`,
          eyebrow: 'Book lent',
          heading: 'Your book is out in the world',
          bodyHtml:
            greeting(lenderName) +
            paragraph(`You've lent this book to ${esc(borrower_name || borrower_email)} (${esc(borrower_email)}).`) +
            bookCard({
              title: book_title,
              metaHtml: [
                `Borrowed by <strong>${esc(borrower_name || borrower_email)}</strong>`,
                dueDateFormatted ? `Due back <strong>${esc(dueDateFormatted)}</strong>` : '',
              ],
            }) +
            paragraph(`We'll send you both a reminder as the due date approaches.`),
        }),
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});