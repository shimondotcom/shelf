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

    const iconHtml = `<div style="text-align:center;margin-bottom:16px;"><img src="https://media.base44.com/images/public/69dce11f21a53c36c64f1f25/affd6d008_generated_image.png" alt="Shelf" width="56" height="56" style="border-radius:12px;" /></div>`;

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
          html: `${iconHtml}<p>Hi ${book.borrower_name || 'there'},</p><p>Just a heads-up that <strong>"${book.title}"</strong> is due back in 3 days, on <strong>${dueDateFormatted}</strong>.</p><p>If you need more time, you can request an extension right from Shelf — ${lenderName} gets a prompt to approve it.</p><p style="margin:24px 0;"><a href="${appUrl}/dashboard?tab=borrowed-books" style="display:inline-block; background:#7a3b1a; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none; font-weight:500;">Request an extension</a></p><p>Happy reading!<br>Shelf 📚</p>`,
        });
        sent++;

        if (lenderEmail) {
          await sendEmail({
            to: lenderEmail,
            subject: `"${book.title}" is due back from ${book.borrower_name || book.borrower_email} in 3 days`,
            html: `${iconHtml}<p>Hi ${lenderName},</p><p>Just to let you know, <strong>"${book.title}"</strong> is due back from ${book.borrower_name || book.borrower_email} in 3 days, on <strong>${dueDateFormatted}</strong>.</p><p>Shelf 📚</p>`,
          });
          sent++;
        }

      } else if (book.due_date < todayStr) {
        // Overdue reminder
        const daysOverdue = Math.floor((today - new Date(book.due_date)) / (1000 * 60 * 60 * 24));
        await sendEmail({
          to: book.borrower_email,
          subject: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue`,
          html: `${iconHtml}<p>Hi ${book.borrower_name || 'there'},</p><p><strong>"${book.title}"</strong> was due back on ${dueDateFormatted} — that's ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} ago.</p><p>Please return it when you get a chance, or reach out to ${lenderName} to arrange an extension.</p><p>Thanks!<br>Shelf 📚</p>`,
        });
        sent++;

        if (lenderEmail) {
          await sendEmail({
            to: lenderEmail,
            subject: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue — borrowed by ${book.borrower_name || book.borrower_email}`,
            html: `${iconHtml}<p>Hi ${lenderName},</p><p><strong>"${book.title}"</strong> borrowed by ${book.borrower_name || book.borrower_email} is now ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue (was due ${dueDateFormatted}).</p><p>Shelf 📚</p>`,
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