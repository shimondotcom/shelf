import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink } from "../../shared/emailUnsubscribe.ts";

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

    const iconHtml = `<div style="text-align:center;margin-bottom:16px;"><img src="https://media.base44.com/images/public/69dce11f21a53c36c64f1f25/affd6d008_generated_image.png" alt="Shelf" width="56" height="56" style="border-radius:12px;" /></div>`;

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
        html: `${iconHtml}<p>Hi ${book.borrower_name || 'there'},</p><p><strong>"${book.title}"</strong> is due back to ${lenderName} <strong>today</strong>.</p><p>If you need more time, you can request an extension from your dashboard, or reach out to ${lenderName} directly.</p><p><a href="${appUrl}/dashboard?tab=borrowed-books" style="display:inline-block; background:#7a3b1a; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none;">Manage my borrowed books</a></p><p>Happy reading!<br>Shelf 📚</p>`,
      }).catch((e) => console.error(`Borrower due-today email failed for book ${book.id}`, e?.message));
      sent++;

      // Lender: your book is due back today.
      if (lenderEmail) {
        await sendEmail({
          to: lenderEmail,
          subject: `Your book "${book.title}" is due back today`,
          html: `${iconHtml}<p>Hi ${lenderName},</p><p>Your book <strong>"${book.title}"</strong>, borrowed by <strong>${borrowerName}</strong>, is due back <strong>today</strong>.</p><p>They may reach out if they need more time — you can also check in with them or manage the loan from your dashboard.</p><p><a href="${appUrl}/dashboard?tab=lending" style="display:inline-block; background:#7a3b1a; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none;">View my lent books</a></p><p>— Shelf 📚</p>`,
        }).catch((e) => console.error(`Lender due-today email failed for book ${book.id}`, e?.message));
        sent++;
      }
    }

    return Response.json({ sent, due_today_total: dueToday.length, date: todayStr });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});