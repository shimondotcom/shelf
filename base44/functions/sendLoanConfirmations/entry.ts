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

    const iconHtml = `<div style="text-align:center;margin-bottom:16px;"><img src="https://media.base44.com/images/public/69dce11f21a53c36c64f1f25/affd6d008_generated_image.png" alt="Shelf" width="56" height="56" style="border-radius:12px;" /></div>`;

    // Wraps body content in the standard branded email shell (matches the other templates).
    const emailShell = (body) => `
      <div style="background:#faf8f5;padding:32px 16px;font-family:-apple-system,Helvetica,Arial,sans-serif;">
        <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e8e0d5;border-radius:16px;padding:32px 28px;color:#2c1810;line-height:1.6;">
          ${iconHtml}
          ${body}
        </div>
      </div>`;

    // Email to borrower — a guest borrower gets the richer invite email from
    // sendGuestLoanInvite instead (it carries the confirm-receipt link), so skip
    // them here to avoid emailing them twice.
    if (!guest) await sendEmail({
      to: borrower_email,
      subject: `You've borrowed "${book_title}" 📚`,
      html: emailShell(`<p>Hi ${borrower_name || 'there'},</p><p>You've successfully borrowed <strong>"${book_title}"</strong> from ${lenderName}.</p>${dueDateFormatted ? `<p>Please return it by <strong>${dueDateFormatted}</strong>.</p>` : ''}<p>If you need more time, you can request an extension from your dashboard, or just reach out to ${lenderName} to arrange one.</p><p>Enjoy the read!<br>Shelf 📚</p>`),
    });

    // Email to lender
    if (lenderEmail) {
      await sendEmail({
        to: lenderEmail,
        subject: `"${book_title}" has been lent to ${borrower_name || borrower_email}`,
        html: emailShell(`<p>Hi ${lenderName},</p><p>You've lent <strong>"${book_title}"</strong> to ${borrower_name || borrower_email} (${borrower_email}).</p>${dueDateFormatted ? `<p>They should return it by <strong>${dueDateFormatted}</strong>.</p>` : ''}<p>We'll send you both a reminder as the due date approaches.</p><p>Shelf 📚</p>`),
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});