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
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const appUrl = Deno.env.get("BASE44_APP_URL") || 'https://shelf.is';

    // Date 3 days from now
    const soonDate = new Date(today);
    soonDate.setDate(soonDate.getDate() + 3);
    const soonStr = soonDate.toISOString().split('T')[0];

    const allBooks = await base44.asServiceRole.entities.Book.list();
    const checkedOut = allBooks.filter(b => b.status === 'checked_out' && b.due_date && b.borrower_email);

    // Load all libraries once for lender email lookups
    const allLibraries = await base44.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;

    let sent = 0;

    for (const book of checkedOut) {
      const lib = libraryMap[book.library_id];
      const lenderEmail = lib?.owner_email;
      const lenderName = lib?.owner_name || "your friend";
      const dueDateFormatted = new Date(book.due_date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

      if (book.due_date === soonStr) {
        // Upcoming reminder — 3 days before due
        await sendEmail({
          to: book.borrower_email,
          subject: `Reminder: "${book.title}" is due back in 3 days`,
          html: renderEmail({
            preheader: `"${book.title}" is due back on ${dueDateFormatted}. Need longer? Request an extension in one tap.`,
            eyebrow: 'Due in 3 days',
            heading: 'Your book is due back soon',
            bodyHtml:
              greeting(book.borrower_name) +
              paragraph(`Just a heads-up that this book is due back in 3 days.`) +
              bookCard({
                title: book.title,
                author: book.author,
                cover: book.cover_image,
                metaHtml: [`Due back <strong>${esc(dueDateFormatted)}</strong>`, `Borrowed from ${esc(lenderName)}`],
              }) +
              paragraph(`If you need more time, you can request an extension right from Shelf. ${esc(lenderName)} gets a prompt to approve it.`),
            cta: { label: 'Request an extension', url: `${appUrl}/dashboard?tab=borrowed-books` },
            afterCtaHtml: signoff('Happy reading!'),
          }),
        });
        sent++;

        if (lenderEmail) {
          await sendEmail({
            to: lenderEmail,
            subject: `"${book.title}" is due back from ${book.borrower_name || book.borrower_email} in 3 days`,
            html: renderEmail({
              preheader: `${book.borrower_name || book.borrower_email} is due to return "${book.title}" on ${dueDateFormatted}.`,
              eyebrow: 'Due in 3 days',
              heading: 'Your book is coming home soon',
              bodyHtml:
                greeting(lenderName) +
                paragraph(`Just to let you know, this book is due back in 3 days.`) +
                bookCard({
                  title: book.title,
                  author: book.author,
                  cover: book.cover_image,
                  metaHtml: [`Borrowed by <strong>${esc(book.borrower_name || book.borrower_email)}</strong>`, `Due back <strong>${esc(dueDateFormatted)}</strong>`],
                }),
            }),
          });
          sent++;
        }

      } else if (book.due_date < todayStr) {
        // Overdue reminder
        const daysOverdue = Math.floor((today - new Date(book.due_date)) / (1000 * 60 * 60 * 24));
        await sendEmail({
          to: book.borrower_email,
          subject: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue`,
          html: renderEmail({
            preheader: `"${book.title}" was due back ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} ago.`,
            eyebrow: 'Overdue',
            heading: 'This book is overdue',
            bodyHtml:
              greeting(book.borrower_name) +
              bookCard({
                title: book.title,
                author: book.author,
                cover: book.cover_image,
                metaHtml: [`Was due <strong>${esc(dueDateFormatted)}</strong>`, `That's ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} ago`],
              }) +
              paragraph(`Please return it when you get a chance, or reach out to ${esc(lenderName)} to arrange an extension.`) +
              signoff('Thanks!'),
          }),
        });
        sent++;

        if (lenderEmail) {
          await sendEmail({
            to: lenderEmail,
            subject: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue — borrowed by ${book.borrower_name || book.borrower_email}`,
            html: renderEmail({
              preheader: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue.`,
              eyebrow: 'Overdue',
              heading: 'Your book is overdue',
              bodyHtml:
                greeting(lenderName) +
                bookCard({
                  title: book.title,
                  author: book.author,
                  cover: book.cover_image,
                  metaHtml: [
                    `Borrowed by <strong>${esc(book.borrower_name || book.borrower_email)}</strong>`,
                    `<strong>${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue</strong> (was due ${esc(dueDateFormatted)})`,
                  ],
                }),
            }),
          });
          sent++;
        }
      }
    }

    return Response.json({ sent, checked_out_total: checkedOut.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});