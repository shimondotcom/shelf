// Ported from base44/functions/sendLoanConfirmations/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { appendUnsubscribeLink } from "../shared/emailUnsubscribe.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to,
      subject,
      html
    })
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { book_title, borrower_name, borrower_email, library_id, due_date, book_id, guest } = await req.json();
    const dueDateFormatted = due_date ? new Date(due_date).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : null;
    let lenderEmail = null;
    let lenderName = "your friend";
    if (library_id) {
      const lib = await base44.asServiceRole.entities.Library.get(library_id);
      if (lib) {
        lenderEmail = lib.owner_email;
        lenderName = lib.owner_name || lenderName;
      }
    }
    const iconHtml = `<div style="text-align:center;margin-bottom:16px;"><img src="https://uaxgvfogsennfnrrtvmr.supabase.co/storage/v1/object/public/covers/brand/icon.png" alt="Shelf" width="56" height="56" style="border-radius:12px;" /></div>`;
    const emailShell = (body) => `
      <div style="background:#faf8f5;padding:32px 16px;font-family:-apple-system,Helvetica,Arial,sans-serif;">
        <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e8e0d5;border-radius:16px;padding:32px 28px;color:#2c1810;line-height:1.6;">
          ${iconHtml}
          ${body}
        </div>
      </div>`;
    if (!guest) await sendEmail({
      to: borrower_email,
      subject: `You've borrowed "${book_title}" \u{1F4DA}`,
      html: emailShell(`<p>Hi ${borrower_name || "there"},</p><p>You've successfully borrowed <strong>"${book_title}"</strong> from ${lenderName}.</p>${dueDateFormatted ? `<p>Please return it by <strong>${dueDateFormatted}</strong>.</p>` : ""}<p>If you need more time, you can request an extension from your dashboard, or just reach out to ${lenderName} to arrange one.</p><p>Enjoy the read!<br>Shelf \u{1F4DA}</p>`)
    });
    if (lenderEmail) {
      await sendEmail({
        to: lenderEmail,
        subject: `"${book_title}" has been lent to ${borrower_name || borrower_email}`,
        html: emailShell(`<p>Hi ${lenderName},</p><p>You've lent <strong>"${book_title}"</strong> to ${borrower_name || borrower_email} (${borrower_email}).</p>${dueDateFormatted ? `<p>They should return it by <strong>${dueDateFormatted}</strong>.</p>` : ""}<p>We'll send you both a reminder as the due date approaches.</p><p>Shelf \u{1F4DA}</p>`)
      });
    }
    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
