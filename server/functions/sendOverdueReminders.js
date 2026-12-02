// Ported from base44/functions/sendOverdueReminders/entry.ts — do not edit by hand.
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
    const base44 = createClientFromRequest(req);
    const today = /* @__PURE__ */ new Date();
    const target = new Date(today);
    target.setDate(target.getDate() - 2);
    const targetStr = target.toISOString().split("T")[0];
    const allBooks = await base44.asServiceRole.entities.Book.list();
    const overdue = allBooks.filter(
      (b) => b.status === "checked_out" && b.due_date === targetStr && b.borrower_email
    );
    const allLibraries = await base44.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;
    const iconHtml = `<div style="text-align:center;margin-bottom:16px;"><img src="https://uaxgvfogsennfnrrtvmr.supabase.co/storage/v1/object/public/covers/brand/icon.png" alt="Shelf" width="56" height="56" style="border-radius:12px;" /></div>`;
    let sent = 0;
    for (const book of overdue) {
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
        subject: `A friendly reminder about "${book.title}"`,
        html: `${iconHtml}<p>Hi ${book.borrower_name || "there"},</p><p>Just a friendly nudge \u2014 <strong>"${book.title}"</strong> was due back on <strong>${dueDateFormatted}</strong>, a couple of days ago.</p><p>Whenever you get a chance, please return it to ${lenderName} or reach out to arrange a little more time. No rush \u2014 we just wanted to remind you.</p><p>Happy reading!<br>Shelf \u{1F4DA}</p>`
      });
      sent++;
    }
    return Response.json({ sent, overdue_total: overdue.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
