import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, paragraph, bookCard, button, divider, subheading, esc } from "../../shared/emailLayout.ts";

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

    const html = renderEmail({
      preheader: `${lender} lent you "${book_title}". Let them know it reached you, no account needed.`,
      eyebrow: 'A book for you',
      heading: `${guest_name || 'Hello'}, ${lender} lent you a book`,
      bodyHtml:
        paragraph(`Here's what you have, and how to let ${esc(lender)} know you got it.`, { muted: true }) +
        bookCard({
          title: book_title,
          author: book_author,
          metaHtml: [
            `Lent to you by <strong>${esc(lender)}</strong>`,
            dueDateFormatted ? `Due back <strong>${esc(dueDateFormatted)}</strong>` : '',
          ],
        }) +
        paragraph(`Let ${esc(lender)} know the book reached you. One tap, no account needed:`),
      cta: { label: 'Confirm I received it', url: confirmUrl },
      afterCtaHtml:
        divider() +
        subheading('Want to keep track of it?') +
        paragraph(`Create a free Shelf account with this email address and the loan shows up on your own shelf, with due-date reminders.`, { muted: true }) +
        button('Create your free account', joinUrl, 'secondary'),
    });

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