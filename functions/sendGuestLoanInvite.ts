import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, button, divider, subheading, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";

// Emails someone who isn't on Shelf yet: tells them a book was lent to them,
// when it's due, and gives them a no-account-needed link to confirm receipt
// plus a nudge to create an account.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { book_title, book_author, guest_name, guest_email, lender_name, due_date, token } = await req.json();

    if (!guest_email || !token) {
      return Response.json({ error: 'Missing required fields: guest_email and token' }, { status: 400 });
    }

    // Respect the recipient's email preferences.
    if (await shouldSkipEmail(api, guest_email, 'transactional')) {
      return Response.json({ skipped: true });
    }

    if (!RESEND_API_KEY) {
      return Response.json({ error: 'Email is not configured.' }, { status: 500 });
    }

    // The guest has no account, so write to them in the language of the person lending the book.
    const me = await api.auth.me();
    const { t, subjectLine, formatDate, renderEmail, bookCard } = emailKit(await emailLang(api, guest_email, me?.email));

    const lender = lender_name || t("A friend");
    const dueDateFormatted = due_date
      ? formatDate(due_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
      : null;

    const confirmUrl = `${APP_URL()}/guest-loan/${token}`;
    const joinUrl = `${APP_URL()}/welcome`;

    const html = renderEmail({
      preheader: t("{lender} lent you \"{bookTitle}\". Let them know it reached you, no account needed.", { lender, bookTitle: book_title }),
      eyebrow: t("A book for you"),
      heading: t("{guestName}, {lender} lent you a book", { guestName: guest_name || t('Hello'), lender }),
      bodyHtml:
        paragraph(t("Here's what you have, and how to let {lender} know you got it.", { lender: esc(lender) }), { muted: true }) +
        bookCard({
          title: book_title,
          author: book_author,
          metaHtml: [
            t("Lent to you by <strong>{lender}</strong>", { lender: esc(lender) }),
            dueDateFormatted ? t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }) : '',
          ],
        }) +
        paragraph(t("Let {lender} know the book reached you. One tap, no account needed:", { lender: esc(lender) })),
      cta: { label: t("Confirm I received it"), url: confirmUrl },
      afterCtaHtml:
        divider() +
        subheading(t("Want to keep track of it?")) +
        paragraph(t("Create a Shelf account with this email address and the loan shows up on your own shelf, with due-date reminders."), { muted: true }) +
        button(t("Create your account"), joinUrl, 'secondary'),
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
        subject: subjectLine(t("{lender} lent you \"{bookTitle}\" 📚", { lender, bookTitle: book_title })),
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