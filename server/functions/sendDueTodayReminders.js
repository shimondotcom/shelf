// Generated from functions/sendDueTodayReminders.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink } from "../shared/emailUnsubscribe.js";
import { paragraph, esc } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { depositNote } from "../shared/deposits.js";
import { alsoEmail, channelNote, hasInbox, sendAlert } from "../shared/whatsappAlerts.js";
import { personName } from "../shared/groups.js";
import { reminderRun } from "../shared/shabbat.js";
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
    const run = await reminderRun(api, req, "sendDueTodayReminders");
    if (run.late) return Response.json({ sent: 0, skipped: "the day has passed" });
    const todayStr = run.now.toISOString().split("T")[0];
    const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
    const allBooks = await api.asServiceRole.entities.Book.list();
    const dueToday = allBooks.filter(
      (b) => b.status === "checked_out" && b.due_date === todayStr && b.borrower_email
    );
    const allLibraries = await api.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;
    let sent = 0;
    for (const book of dueToday) {
      const lib = libraryMap[book.library_id];
      const lenderEmail = book.owner_email || lib?.owner_email;
      const tellBorrower = !await run.skip(book.borrower_email);
      const alerted = tellBorrower && await sendAlert(
        api,
        book.borrower_email,
        "due_today",
        [book.title, book.owner_name || lib?.owner_name || "a friend"],
        { key: `due_today:${book.id}:${book.due_date}` }
      );
      const kit = emailKit(await emailLang(api, book.borrower_email, lenderEmail));
      const { t, subjectLine, renderEmail, greeting, bookCard, signoff } = kit;
      const lenderName = book.owner_name || lib?.owner_name || t("your friend");
      if (tellBorrower && await alsoEmail(api, book.borrower_email, alerted)) await sendEmail({
        to: book.borrower_email,
        subject: subjectLine(t('"{title}" is due back today', { title: book.title })),
        html: renderEmail({
          preheader: t('"{title}" is due back to {lenderName} today. Need more time? Request an extension.', { title: book.title, lenderName }),
          eyebrow: t("Due today"),
          heading: t("Your book is due back today"),
          bodyHtml: greeting(book.borrower_name) + bookCard({
            title: book.title,
            author: book.author,
            cover: book.cover_image,
            metaHtml: [t("Due back to {lenderName} <strong>today</strong>", { lenderName: esc(lenderName) })]
          }) + await depositNote(api, book, "borrower", kit) + paragraph(t("If you need more time, you can request an extension on your Lending page, or reach out to {lenderName} directly.", { lenderName: esc(lenderName) })),
          cta: { label: t("Manage my borrowed books"), url: `${appUrl}/dashboard?tab=lending` },
          afterCtaHtml: signoff(t("Happy reading!")),
          footerNote: channelNote(t, alerted)
        })
      }).catch((e) => console.error(`Borrower due-today email failed for book ${book.id}`, e?.message));
      if (tellBorrower) sent++;
      if (hasInbox(lenderEmail) && !await run.skip(lenderEmail)) {
        const kit2 = emailKit(await emailLang(api, lenderEmail));
        const { t: t2, subjectLine: subjectLine2, renderEmail: renderEmail2, greeting: greeting2, bookCard: bookCard2 } = kit2;
        const lenderName2 = book.owner_name || lib?.owner_name || t2("your friend");
        await sendEmail({
          to: lenderEmail,
          subject: subjectLine2(t2('Your book "{title}" is due back today', { title: book.title })),
          html: renderEmail2({
            preheader: t2('{borrowerName} is due to return "{title}" today.', { borrowerName: personName(book.borrower_name, book.borrower_email, t2), title: book.title }),
            eyebrow: t2("Due today"),
            heading: t2("Your book is due back today"),
            bodyHtml: greeting2(lenderName2) + bookCard2({
              title: book.title,
              author: book.author,
              cover: book.cover_image,
              metaHtml: [t2("Borrowed by <strong>{borrowerName}</strong>", { borrowerName: esc(personName(book.borrower_name, book.borrower_email, t2)) }), t2("Due back <strong>today</strong>")]
            }) + await depositNote(api, book, "lender", kit2) + paragraph(t2("They may reach out if they need more time. You can also check in with them, or give them longer on your Lending page.")),
            cta: { label: t2("View my lent books"), url: `${appUrl}/dashboard?tab=lending` }
          })
        }).catch((e) => console.error(`Lender due-today email failed for book ${book.id}`, e?.message));
        sent++;
      }
    }
    return Response.json({ sent, due_today_total: dueToday.length, date: todayStr });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
