// Generated from functions/sendDueSoonReminders.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink } from "../shared/emailUnsubscribe.js";
import { paragraph, esc } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { depositNote } from "../shared/deposits.js";
import { alertDate, alsoEmail, channelNote, sendAlert } from "../shared/whatsappAlerts.js";
import { reminderRun } from "../shared/shabbat.js";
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
    const run = await reminderRun(api, req, "sendDueSoonReminders");
    const today = run.now;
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
      if (run.late && book.due_date < (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) continue;
      if (await run.skip(book.borrower_email)) continue;
      const lib = libraryMap[book.library_id];
      const alerted = await sendAlert(
        api,
        book.borrower_email,
        "due_soon",
        (lang) => [book.title, lib?.owner_name || "a friend", alertDate(book.due_date, lang)],
        { key: `due_soon:${book.id}:${book.due_date}` }
      );
      if (!await alsoEmail(api, book.borrower_email, alerted)) continue;
      const kit = emailKit(await emailLang(api, book.borrower_email, lib?.owner_email));
      const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = kit;
      const lenderName = lib?.owner_name || t("your friend");
      const dueDateFormatted = formatDate(book.due_date, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
      const dueOn = t('"{title}" is due back to {lenderName} on {dueDate}.', { title: book.title, lenderName, dueDate: dueDateFormatted });
      await sendEmail({
        to: book.borrower_email,
        subject: subjectLine(run.late ? dueOn.replace(/[.。।]$/, "") : t('Reminder: "{title}" is due back in 48 hours', { title: book.title })),
        html: renderEmail({
          preheader: dueOn,
          eyebrow: run.late ? void 0 : t("Due in 2 days"),
          heading: t("A friendly heads-up"),
          bodyHtml: greeting(book.borrower_name) + (run.late ? "" : paragraph(t("Just a reminder that this book is due back in 48 hours."))) + bookCard({
            title: book.title,
            author: book.author,
            cover: book.cover_image,
            metaHtml: [t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }), t("Borrowed from {lenderName}", { lenderName: esc(lenderName) })]
          }) + await depositNote(api, book, "borrower", kit) + paragraph(t("If you need more time, you can request an extension right from Shelf. {lenderName} gets a prompt to approve it.", { lenderName: esc(lenderName) })),
          cta: { label: t("Request an extension"), url: `${appUrl}/dashboard?tab=lending` },
          afterCtaHtml: signoff(t("Happy reading!")),
          footerNote: channelNote(t, alerted)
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
