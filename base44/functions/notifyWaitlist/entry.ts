import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, greeting, paragraph, bookCard } from "../../shared/emailLayout.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";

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
    const body = await req.json();
    // Called from automation (entity event) or directly
    const book_id = body.book_id || body.event?.entity_id || body.data?.id;
    const book_title = body.book_title || body.data?.title || "A book";

    const waitlist = await base44.asServiceRole.entities.Waitlist.filter({ book_id, notified: false });

    if (!waitlist.length) return Response.json({ notified: 0 });

    await Promise.all(waitlist.map(async (entry) => {
      await sendEmail({
        to: entry.email,
        subject: `"${book_title}" is now available on Shelf!`,
        html: renderEmail({
          preheader: `"${book_title}" is available to borrow. Request it before someone else does.`,
          eyebrow: 'Waitlist',
          heading: 'Good news: it’s available',
          bodyHtml:
            greeting(entry.name) +
            paragraph(`A book you were waiting for is now available to borrow.`) +
            bookCard({ title: book_title }) +
            paragraph(`Head to Shelf to request it before someone else does!`),
          cta: { label: 'Open Shelf', url: book_id ? `${appUrl}/book/${book_id}` : appUrl },
        }),
      });
      await base44.asServiceRole.entities.Waitlist.update(entry.id, { notified: true });
    }));

    return Response.json({ notified: waitlist.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});