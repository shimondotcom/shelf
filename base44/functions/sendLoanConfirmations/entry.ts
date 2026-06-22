import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <onboarding@resend.dev>";

async function sendEmail({ to, subject, html }) {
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
    const { book_title, borrower_name, borrower_email, library_id, due_date } = await req.json();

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

    // Email to borrower
    await sendEmail({
      to: borrower_email,
      subject: `You've borrowed "${book_title}" 📚`,
      html: `<p>Hi ${borrower_name || 'there'},</p><p>You've successfully borrowed <strong>"${book_title}"</strong> from ${lenderName}.</p>${dueDateFormatted ? `<p>Please return it by <strong>${dueDateFormatted}</strong>.</p>` : ''}<p>If you need more time, just reach out to ${lenderName} to arrange an extension.</p><p>Enjoy the read!<br>Shelf 📚</p>`,
    });

    // Email to lender
    if (lenderEmail) {
      await sendEmail({
        to: lenderEmail,
        subject: `"${book_title}" has been lent to ${borrower_name || borrower_email}`,
        html: `<p>Hi ${lenderName},</p><p>You've lent <strong>"${book_title}"</strong> to ${borrower_name || borrower_email} (${borrower_email}).</p>${dueDateFormatted ? `<p>They should return it by <strong>${dueDateFormatted}</strong>.</p>` : ''}<p>We'll send you both a reminder as the due date approaches.</p><p>Shelf 📚</p>`,
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});