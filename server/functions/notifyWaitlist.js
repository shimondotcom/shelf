// Generated from functions/notifyWaitlist.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink } from "../shared/emailUnsubscribe.js";
import { paragraph } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { alsoEmail, channelNote, sendAlert } from "../shared/whatsappAlerts.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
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
    const api = createClientFromRequest(req);
    const body = await req.json();
    const book_id = body.book_id || body.event?.entity_id || body.data?.id;
    const book_title = body.book_title || body.data?.title || "A book";
    const waitlist = await api.asServiceRole.entities.Waitlist.filter({ book_id, notified: false });
    if (!waitlist.length) return Response.json({ notified: 0 });
    await Promise.all(waitlist.map(async (entry) => {
      const alerted = !!book_id && await sendAlert(api, entry.email, "book_back", [book_title, `${appUrl}/book/${book_id}`], { key: `book_back:${entry.id}` });
      const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, entry.email, body.data?.owner_email));
      if (await alsoEmail(api, entry.email, alerted)) await sendEmail({
        to: entry.email,
        subject: subjectLine(t('"{bookTitle}" is now available on Shelf!', { bookTitle: book_title })),
        html: renderEmail({
          preheader: t('"{bookTitle}" is available to borrow. Request it before someone else does.', { bookTitle: book_title }),
          eyebrow: t("Waitlist"),
          heading: t("Good news: it\u2019s available"),
          bodyHtml: greeting(entry.name) + paragraph(t("A book you were waiting for is now available to borrow.")) + bookCard({ title: book_title, author: body.data?.author, cover: body.data?.cover_image }) + paragraph(t("Head to Shelf to request it before someone else does!")),
          cta: book_id ? { label: t("Request this book"), url: `${appUrl}/book/${book_id}` } : { label: t("Open Shelf"), url: appUrl },
          footerNote: channelNote(t, alerted)
        })
      });
      await api.asServiceRole.entities.Waitlist.update(entry.id, { notified: true });
    }));
    return Response.json({ notified: waitlist.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
