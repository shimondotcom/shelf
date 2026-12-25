import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { depositNote } from "./shared/deposits.ts";
import { alertDate, alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";
import { reminderRun } from "./shared/shabbat.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({ from: RESEND_FROM, to, subject, html }),
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'sendOverdueReminders');

    // Target date = exactly 2 days before today. We email borrowers whose book
    // was due 2 days ago and still hasn't been marked as returned.
    const today = run.now;
    const target = new Date(today);
    target.setDate(target.getDate() - 2);
    const targetStr = target.toISOString().split('T')[0];

    const allBooks = await api.asServiceRole.entities.Book.list();
    const overdue = allBooks.filter(
      (b) => b.status === 'checked_out' && b.due_date === targetStr && b.borrower_email
    );

    const allLibraries = await api.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;

    let sent = 0;

    for (const book of overdue) {
      if (await run.skip(book.borrower_email)) continue;
      const lib = libraryMap[book.library_id];
      const alerted = await sendAlert(api, book.borrower_email, 'overdue', (lang) => [book.title, lib?.owner_name || 'a friend', alertDate(book.due_date, lang)],
        { key: `overdue:${book.id}:${book.due_date}` });
      if (!(await alsoEmail(api, book.borrower_email, alerted))) continue;
      const kit = emailKit(await emailLang(api, book.borrower_email, lib?.owner_email));
      const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = kit;
      const lenderName = lib?.owner_name || t("your friend");
      const dueDateFormatted = formatDate(book.due_date, {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      });

      await sendEmail({
        to: book.borrower_email,
        subject: subjectLine(t("A friendly reminder about \"{title}\"", { title: book.title })),
        html: renderEmail({
          preheader: t("\"{title}\" was due back on {dueDate}. No rush, just a reminder.", { title: book.title, dueDate: dueDateFormatted }),
          eyebrow: t("Gentle reminder"),
          heading: t("Still enjoying this one?"),
          bodyHtml:
            greeting(book.borrower_name) +
            paragraph(t("Just a friendly nudge: this book was due back a couple of days ago.")) +
            bookCard({
              title: book.title,
              author: book.author,
              cover: book.cover_image,
              metaHtml: [t("Was due <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }), t("Borrowed from {lenderName}", { lenderName: esc(lenderName) })],
            }) +
            paragraph(t("Whenever you get a chance, please return it to {lenderName} or reach out to arrange a little more time. No rush, we just wanted to remind you.", { lenderName: esc(lenderName) })) +
            await depositNote(api, book, 'borrower', kit),
          cta: { label: t("Request an extension"), url: `${appUrl}/dashboard?tab=lending` },
          afterCtaHtml: signoff(t("Happy reading!")),
          footerNote: channelNote(t, alerted),
        }),
      });
      sent++;
    }

    return Response.json({ sent, overdue_total: overdue.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});