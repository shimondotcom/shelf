import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const APP_URL = () => Deno.env.get("BASE44_APP_URL") || "https://shelf.is";

// Emails someone who isn't on Shelf yet: tells them a book was lent to them,
// when it's due, and gives them a no-account-needed link to confirm receipt
// plus a nudge to create an account.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { book_title, book_author, guest_name, guest_email, lender_name, due_date, token } = await req.json();

    if (!guest_email || !token) {
      return Response.json({ error: 'Missing required fields: guest_email and token' }, { status: 400 });
    }

    // Respect the recipient's email preferences.
    if (await shouldSkipEmail(base44, guest_email, 'transactional')) {
      return Response.json({ skipped: true });
    }

    if (!RESEND_API_KEY) {
      return Response.json({ error: 'Email is not configured.' }, { status: 500 });
    }

    const lender = lender_name || 'A friend';
    const dueDateFormatted = due_date
      ? new Date(due_date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
      : null;

    const confirmUrl = `${APP_URL()}/guest-loan/${token}`;
    const joinUrl = `${APP_URL()}/welcome`;

    const html = `
      <div style="background:#faf8f5;padding:32px 16px;font-family:'Arial',Arial,sans-serif;">
        <div style="max-width:520px;margin:0 auto;">
          <div style="background:#763b19;border-radius:12px 12px 0 0;padding:20px 28px;text-align:center;">
            <img src="https://media.base44.com/images/public/69dce11f21a53c36c64f1f25/a1a462c50_logo.png" alt="Shelf" width="40" height="40" style="border-radius:8px;vertical-align:middle;" />
            <span style="color:#faf8f5;font-size:20px;font-weight:bold;margin-left:10px;vertical-align:middle;">Shelf</span>
          </div>

          <div style="background:#ffffff;border:1px solid #e7e2da;border-top:none;border-radius:0 0 12px 12px;padding:32px 28px;color:#231e1a;line-height:1.6;font-size:15px;">
            <p style="margin:0 0 6px;font-size:22px;font-weight:bold;">${guest_name || 'Hello'}, ${lender} lent you a book</p>
            <p style="margin:0 0 22px;color:#7e7167;font-size:14px;">Here's what you have, and how to let ${lender} know you got it.</p>

            <div style="background:#faf8f5;border:1px solid #e7e2da;border-radius:12px;padding:18px 20px;">
              <p style="margin:0;font-size:17px;font-weight:bold;">${book_title}</p>
              ${book_author ? `<p style="margin:4px 0 0;color:#7e7167;font-size:14px;">by ${book_author}</p>` : ''}
              <p style="margin:12px 0 0;font-size:14px;">Lent to you by <strong>${lender}</strong></p>
              ${dueDateFormatted ? `<p style="margin:4px 0 0;font-size:14px;">Due back <strong>${dueDateFormatted}</strong></p>` : ''}
            </div>

            <p style="margin:24px 0 0;font-size:14px;">Let ${lender} know the book reached you — one tap, no account needed:</p>
            <div style="text-align:center;margin:18px 0 0;">
              <a href="${confirmUrl}" style="display:inline-block;background:#763b19;color:#faf8f5;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 28px;border-radius:12px;">Confirm I received it</a>
            </div>

            <div style="border-top:1px solid #e7e2da;margin:28px 0 0;padding-top:22px;">
              <p style="margin:0;font-size:15px;font-weight:bold;">Want to keep track of it?</p>
              <p style="margin:6px 0 14px;color:#7e7167;font-size:14px;">Create a free Shelf account with this email address and the loan shows up on your own shelf, with due-date reminders.</p>
              <div style="text-align:center;">
                <a href="${joinUrl}" style="display:inline-block;background:#ffffff;color:#763b19;border:1px solid #763b19;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:12px;">Create your free account</a>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: guest_email,
        subject: `${lender} lent you "${book_title}" 📚`,
        html: appendUnsubscribeLink(html, guest_email),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const error = await res.text();
      throw new Error(`Resend error: ${error}`);
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});