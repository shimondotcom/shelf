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
    body: JSON.stringify({ from: RESEND_FROM, to, subject, html }),
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}

// Daily job: for every book due back TODAY, email both the borrower (with a
// nudge to request more time if needed) and the lender.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const todayStr = new Date().toISOString().split('T')[0];
    const appUrl = Deno.env.get("BASE44_APP_URL") || 'https://shelf.is';

    const allBooks = await base44.asServiceRole.entities.Book.list();
    const dueToday = allBooks.filter(
      b => b.status === 'checked_out' && b.due_date === todayStr && b.borrower_email
    );

    // Load libraries for lender lookup fallback.
    const allLibraries = await base44.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;

    let sent = 0;

    for (const book of dueToday) {
      const lib = libraryMap[book.library_id];
      const lenderName = book.owner_name || lib?.owner_name || "your friend";
      const lenderEmail = book.owner_email || lib?.owner_email;
      const borrowerName = book.borrower_name || book.borrower_email;

      // Borrower: it's due today — return it or ask for more time.
      await sendEmail({
        to: book.borrower_email,
        subject: `"${book.title}" is due back today`,
        html: renderEmail({
          preheader: `"${book.title}" is due back to ${lenderName} today. Need more time? Request an extension.`,
          eyebrow: 'Due today',
          heading: 'Your book is due back today',
          bodyHtml:
            greeting(book.borrower_name) +
            bookCard({
              title: book.title,
              author: book.author,
              cover: book.cover_image,
              metaHtml: [`Due back to ${esc(lenderName)} <strong>today</strong>`],
            }) +
            paragraph(`If you need more time, you can request an extension from your dashboard, or reach out to ${esc(lenderName)} directly.`),
          cta: { label: 'Manage my borrowed books', url: `${appUrl}/dashboard?tab=borrowed-books` },
          afterCtaHtml: signoff('Happy reading!'),
        }),
      }).catch((e) => console.error(`Borrower due-today email failed for book ${book.id}`, e?.message));
      sent++;

      // Lender: your book is due back today.
      if (lenderEmail) {
        await sendEmail({
          to: lenderEmail,
          subject: `Your book "${book.title}" is due back today`,
          html: renderEmail({
            preheader: `${borrowerName} is due to return "${book.title}" today.`,
            eyebrow: 'Due today',
            heading: 'Your book is due back today',
            bodyHtml:
              greeting(lenderName) +
              bookCard({
                title: book.title,
                author: book.author,
                cover: book.cover_image,
                metaHtml: [`Borrowed by <strong>${esc(borrowerName)}</strong>`, `Due back <strong>today</strong>`],
              }) +
              paragraph(`They may reach out if they need more time. You can also check in with them or manage the loan from your dashboard.`),
            cta: { label: 'View my lent books', url: `${appUrl}/dashboard?tab=lending` },
          }),
        }).catch((e) => console.error(`Lender due-today email failed for book ${book.id}`, e?.message));
        sent++;
      }
    }

    return Response.json({ sent, due_today_total: dueToday.length, date: todayStr });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});