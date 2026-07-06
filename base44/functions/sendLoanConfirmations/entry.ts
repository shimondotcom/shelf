import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelfshare.org>";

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
    const { book_title, borrower_name, borrower_email, library_id, due_date, book_id } = await req.json();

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

    // Is this borrower a registered user? If not, we'll add a friendly sign-up nudge.
    let isRegistered = false;
    if (borrower_email) {
      const existing = await base44.asServiceRole.entities.User.filter({ email: borrower_email.toLowerCase() }).catch(() => []);
      isRegistered = (existing || []).length > 0;
    }

    const appUrlBase = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
    const signupUrl = `${appUrlBase}/welcome?invite=1`;
    const bookUrl = book_id ? `${appUrlBase}/book/${book_id}` : null;

    const ctaLink = (href, label) =>
      `<a href="${href}" style="color:#8B4513 !important;text-decoration:none;font-weight:600;font-size:14px;">${label} →</a>`;

    const signupBlock = isRegistered ? '' : `
      <div style="background:linear-gradient(135deg,#f5f0eb 0%,#faf8f5 100%);border:1px solid #e8e0d5;border-radius:12px;padding:20px;margin:20px 0;">
        <h3 style="margin:0 0 8px;font-family:Georgia,serif;color:#2c1810;font-size:17px;">📚 Join Shelf — it's free</h3>
        <p style="margin:0 0 16px;color:#555;font-size:14px;line-height:1.6;">You just borrowed a book from a friend. With a free Shelf account you can track your loans, discover more books to borrow, and share your own library.</p>
        <a href="${signupUrl}" style="display:inline-block;background:#8B4513;color:#ffffff !important;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;font-size:15px;margin-bottom:16px;">Create your free account →</a>
        <table style="width:100%;border-collapse:collapse;margin-top:8px;">
          ${bookUrl ? `<tr><td style="padding:6px 0;border-top:1px solid #e8e0d5;">${ctaLink(bookUrl, `View "${book_title}"`)}</td></tr>` : ''}
          <tr><td style="padding:6px 0;border-top:1px solid #e8e0d5;">${ctaLink(`${appUrlBase}/dashboard`, 'Browse more books to borrow')}</td></tr>
          <tr><td style="padding:6px 0;border-top:1px solid #e8e0d5;">${ctaLink(`${appUrlBase}/dashboard?tab=my-library`, 'Share your own books')}</td></tr>
        </table>
      </div>`;

    // Email to borrower
    await sendEmail({
      to: borrower_email,
      subject: `You've borrowed "${book_title}" 📚`,
      html: `${iconHtml}<p>Hi ${borrower_name || 'there'},</p><p>You've successfully borrowed <strong>"${book_title}"</strong> from ${lenderName}.</p>${dueDateFormatted ? `<p>Please return it by <strong>${dueDateFormatted}</strong>.</p>` : ''}<p>If you need more time, just reach out to ${lenderName} to arrange an extension.</p>${signupBlock}<p>Enjoy the read!<br>Shelf 📚</p>`,
    });

    // Email to lender
    if (lenderEmail) {
      await sendEmail({
        to: lenderEmail,
        subject: `"${book_title}" has been lent to ${borrower_name || borrower_email}`,
        html: `${iconHtml}<p>Hi ${lenderName},</p><p>You've lent <strong>"${book_title}"</strong> to ${borrower_name || borrower_email} (${borrower_email}).</p>${dueDateFormatted ? `<p>They should return it by <strong>${dueDateFormatted}</strong>.</p>` : ''}<p>We'll send you both a reminder as the due date approaches.</p><p>Shelf 📚</p>`,
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});