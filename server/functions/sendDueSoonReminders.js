// Generated from functions/sendDueSoonReminders.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink } from "../shared/emailUnsubscribe.js";
import { renderEmail, greeting, paragraph, bookCard, signoff, esc } from "../shared/emailLayout.js";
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
    body: JSON.stringify({ from: RESEND_FROM, to, subject, html })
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
    const today = /* @__PURE__ */ new Date();
    const targetDate = new Date(today);
    targetDate.setDate(targetDate.getDate() + 2);
    const targetStr = targetDate.toISOString().split("T")[0];
    const allBooks = await api.asServiceRole.entities.Book.list();
    const dueSoon = allBooks.filter(
      (b) => b.status === "checked_out" && b.due_date === targetStr && b.borrower_email
    );
    const allLibraries = await api.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;
    let sent = 0;
    for (const book of dueSoon) {
      const lib = libraryMap[book.library_id];
      const lenderName = lib?.owner_name || "your friend";
      const dueDateFormatted = new Date(book.due_date).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
      await sendEmail({
        to: book.borrower_email,
        subject: `Reminder: "${book.title}" is due back in 48 hours`,
        html: renderEmail({
          preheader: `"${book.title}" is due back to ${lenderName} on ${dueDateFormatted}.`,
          eyebrow: "Due in 2 days",
          heading: "A friendly heads-up",
          bodyHtml: greeting(book.borrower_name) + paragraph(`Just a reminder that this book is due back in 48 hours.`) + bookCard({
            title: book.title,
            author: book.author,
            cover: book.cover_image,
            metaHtml: [`Due back <strong>${esc(dueDateFormatted)}</strong>`, `Borrowed from ${esc(lenderName)}`]
          }) + paragraph(`If you need more time, reach out to ${esc(lenderName)} to arrange an extension.`) + signoff("Happy reading!")
        })
      });
      sent++;
    }
    return Response.json({ sent, due_soon_total: dueSoon.length, target_date: targetStr });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
