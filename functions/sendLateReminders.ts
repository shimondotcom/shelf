import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { depositNote } from "./shared/deposits.ts";
import { alertContact, alertDate, alsoEmail, hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { personName } from "./shared/groups.ts";
import { reminderRun } from "./shared/shabbat.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendEmail({ to, subject, html }) {
  if (!hasInbox(to)) return null; // joined over WhatsApp, no email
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

// Late books: a gentle note to the borrower on day 2 (sendOverdueReminders), then one email
// to each side on day 5 and every 3 days after. Day 14, when a deposit can first be
// claimed (CLAIM_AFTER_DAYS), is one of them.
export const lateEmailDue = (daysOverdue) => daysOverdue > 2 && (daysOverdue - 2) % 3 === 0;

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'sendLateReminders');
    const today = run.now;
    const todayStr = today.toISOString().split('T')[0];
    const appUrl = Deno.env.get("APP_URL") || 'https://shelf.is';

    // Date 3 days from now
    const soonDate = new Date(today);
    soonDate.setDate(soonDate.getDate() + 3);
    const soonStr = soonDate.toISOString().split('T')[0];

    const allBooks = await api.asServiceRole.entities.Book.list();
    const checkedOut = allBooks.filter(b => b.status === 'checked_out' && b.due_date && b.borrower_email);

    // Load all libraries once for lender email lookups
    const allLibraries = await api.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;

    let sent = 0;

    for (const book of checkedOut) {
      const lib = libraryMap[book.library_id];
      const lenderEmail = lib?.owner_email;
      const daysLate = (day) => Math.floor((day.getTime() - new Date(book.due_date).getTime()) / (1000 * 60 * 60 * 24));
      if (book.due_date !== soonStr && !lateEmailDue(daysLate(today))) continue;
      const daysOverdue = daysLate(new Date());

      const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      const kit = emailKit(await emailLang(api, book.borrower_email, lenderEmail));
      const { t, tn, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = kit;
      const lenderName = lib?.owner_name || t("your friend");
      const dueDateFormatted = formatDate(book.due_date, dateOptions);
      // Borrowers who chose WhatsApp only: Dewey reminds them the day after this email, and
      // sends the late reminders below.
      const contact = hasInbox(book.borrower_email) ? await alertContact(api, book.borrower_email).catch(() => null) : null;
      const onWhatsApp = contact?.channel === 'whatsapp';
      const tellBorrower = !(await run.skip(book.borrower_email));
      const tellLender = !!lenderEmail && !(await run.skip(lenderEmail));

      if (book.due_date === soonStr) {
        // Upcoming reminder — 3 days before due
        // Kept over Shabbat until the next day: they get the 2-day reminder that day anyway.
        if (tellBorrower && !onWhatsApp && !run.late) await sendEmail({
          to: book.borrower_email,
          subject: subjectLine(t("Reminder: \"{title}\" is due back in 3 days", { title: book.title })),
          html: renderEmail({
            preheader: t("\"{title}\" is due back on {dueDate}. Need longer? Request an extension in one tap.", { title: book.title, dueDate: dueDateFormatted }),
            eyebrow: t("Due in 3 days"),
            heading: t("Your book is due back soon"),
            bodyHtml:
              greeting(book.borrower_name) +
              paragraph(t("Just a heads-up that this book is due back in 3 days.")) +
              bookCard({
                title: book.title,
                author: book.author,
                cover: book.cover_image,
                metaHtml: [t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }), t("Borrowed from {lenderName}", { lenderName: esc(lenderName) })],
              }) +
              await depositNote(api, book, 'borrower', kit) +
              paragraph(t("If you need more time, you can request an extension right from Shelf. {lenderName} gets a prompt to approve it.", { lenderName: esc(lenderName) })),
            cta: { label: t("Request an extension"), url: `${appUrl}/dashboard?tab=lending` },
            afterCtaHtml: signoff(t("Happy reading!")),
          }),
        });
        if (tellBorrower) sent++;

        if (tellLender && daysOverdue <= 0) {
          const kit = emailKit(await emailLang(api, lenderEmail));
          const { t, tn, subjectLine, formatDate, renderEmail, greeting, bookCard } = kit;
          const lenderName = lib?.owner_name || t("your friend");
          const dueDateFormatted = formatDate(book.due_date, dateOptions);
          const dueOn = t("{borrowerName} is due to return \"{title}\" on {dueDate}.", { borrowerName: personName(book.borrower_name, book.borrower_email, t), title: book.title, dueDate: dueDateFormatted });
          await sendEmail({
            to: lenderEmail,
            subject: subjectLine(run.late ? dueOn.replace(/[.。।]$/, "") : t("\"{title}\" is due back from {borrowerName} in 3 days", { title: book.title, borrowerName: personName(book.borrower_name, book.borrower_email, t) })),
            html: renderEmail({
              preheader: dueOn,
              eyebrow: run.late ? undefined : t("Due in 3 days"),
              heading: t("Your book is coming home soon"),
              bodyHtml:
                greeting(lenderName) +
                (run.late ? "" : paragraph(t("Just to let you know, this book is due back in 3 days."))) +
                bookCard({
                  title: book.title,
                  author: book.author,
                  cover: book.cover_image,
                  metaHtml: [t("Borrowed by <strong>{borrowerName}</strong>", { borrowerName: esc(personName(book.borrower_name, book.borrower_email, t)) }), t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) })],
                }) +
                await depositNote(api, book, 'lender', kit),
              cta: { label: t("View my lent books"), url: `${appUrl}/dashboard?tab=lending` },
            }),
          });
          sent++;
        }

      } else if (book.due_date < todayStr) {
        // Overdue reminder
        const alerted = tellBorrower && onWhatsApp && await sendAlert(api, book.borrower_email, 'overdue',
          (lang) => [book.title, lib?.owner_name || 'a friend', alertDate(book.due_date, lang)], { key: `overdue:${book.id}:${todayStr}` });
        if (tellBorrower && await alsoEmail(api, book.borrower_email, alerted)) await sendEmail({
          to: book.borrower_email,
          subject: subjectLine(tn(daysOverdue, "\"{title}\" is {count} day overdue", "\"{title}\" is {count} days overdue", { title: book.title })),
          html: renderEmail({
            preheader: tn(daysOverdue, "\"{title}\" was due back {count} day ago.", "\"{title}\" was due back {count} days ago.", { title: book.title }),
            eyebrow: t("Overdue"),
            heading: t("This book is overdue"),
            bodyHtml:
              greeting(book.borrower_name) +
              bookCard({
                title: book.title,
                author: book.author,
                cover: book.cover_image,
                metaHtml: [t("Was due <strong>{dueDate}</strong>", { dueDate: esc(dueDateFormatted) }), tn(daysOverdue, "That's {count} day ago", "That's {count} days ago")],
              }) +
              paragraph(t("Please return it when you get a chance, or reach out to {lenderName} to arrange an extension.", { lenderName: esc(lenderName) })) +
              await depositNote(api, book, 'borrower', kit),
            cta: { label: t("Manage my borrowed books"), url: `${appUrl}/dashboard?tab=lending` },
            afterCtaHtml: signoff(t("Thanks!")),
          }),
        });
        if (tellBorrower) sent++;

        if (tellLender) {
          const kit = emailKit(await emailLang(api, lenderEmail));
          const { t, tn, subjectLine, formatDate, renderEmail, greeting, bookCard } = kit;
          const lenderName = lib?.owner_name || t("your friend");
          const dueDateFormatted = formatDate(book.due_date, dateOptions);
          await sendEmail({
            to: lenderEmail,
            subject: subjectLine(tn(daysOverdue, "\"{title}\" is {count} day overdue — borrowed by {borrowerName}", "\"{title}\" is {count} days overdue — borrowed by {borrowerName}", { title: book.title, borrowerName: personName(book.borrower_name, book.borrower_email, t) })),
            html: renderEmail({
              preheader: tn(daysOverdue, "\"{title}\" is {count} day overdue.", "\"{title}\" is {count} days overdue.", { title: book.title }),
              eyebrow: t("Overdue"),
              heading: t("Your book is overdue"),
              bodyHtml:
                greeting(lenderName) +
                bookCard({
                  title: book.title,
                  author: book.author,
                  cover: book.cover_image,
                  metaHtml: [
                    t("Borrowed by <strong>{borrowerName}</strong>", { borrowerName: esc(personName(book.borrower_name, book.borrower_email, t)) }),
                    tn(daysOverdue, "<strong>{count} day overdue</strong> (was due {dueDate})", "<strong>{count} days overdue</strong> (was due {dueDate})", { dueDate: esc(dueDateFormatted) }),
                  ],
                }) +
                await depositNote(api, book, 'lender', kit),
              cta: { label: t("View my lent books"), url: `${appUrl}/dashboard?tab=lending` },
            }),
          });
          sent++;
        }
      }
    }

    return Response.json({ sent, checked_out_total: checkedOut.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});