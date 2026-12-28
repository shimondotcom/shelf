import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, esc } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { depositNote } from "./shared/deposits.ts";
import { alertDate, alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";
import { runsBook } from "./shared/household.ts";
import { keepReminder, onShabbat } from "./shared/shabbat.ts";

const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

// The "Send Reminder" button on a lent book: the owner nudges the borrower by email, WhatsApp
// or both, whichever the borrower chose.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id } = await req.json();
    const book = (await api.asServiceRole.entities.Book.filter({ id: book_id || '' }))[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (!(await runsBook(api.asServiceRole.entities, user, book)) && user.role !== 'admin') {
      return Response.json({ error: 'You can only email people who are borrowing your books' }, { status: 403 });
    }
    if (book.status !== 'checked_out' || !book.borrower_email) {
      return Response.json({ error: 'This book is not currently lent out.' }, { status: 409 });
    }
    if (await shouldSkipEmail(api, book.borrower_email, 'transactional')) {
      return Response.json({ skipped: 'unsubscribed' });
    }

    // On Shabbat it waits until that's over (sendAfterShabbat).
    if (await onShabbat(api.asServiceRole.entities, book.borrower_email)) {
      await keepReminder(api.asServiceRole.entities, book.borrower_email, 'sendLoanReminder', { at: new Date().toISOString(), lender: user.email, book_id: book.id });
      return Response.json({ success: true, sent: 'later' });
    }

    // The same reminder on WhatsApp, at most once a day.
    const today = new Date().toISOString().split('T')[0];
    let alerted: boolean | string = false;
    if (book.due_date) {
      alerted = await sendAlert(api, book.borrower_email, book.due_date < today ? 'overdue' : 'due_soon',
        (lang) => [book.title, book.owner_name || user.full_name || 'a friend', alertDate(book.due_date, lang)],
        { key: `reminder:${book.id}:${today}` });
    }

    // sent: 'later' on Shabbat (above), false when nothing reached them, 'already' when today's WhatsApp reminder had gone out.
    if (!(await alsoEmail(api, book.borrower_email, alerted))) return Response.json({ success: true, sent: alerted });

    const kit = emailKit(await emailLang(api, book.borrower_email, user.email));
    const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = kit;
    const ownerName = book.owner_name || user.full_name || t("your friend");
    const dueDate = book.due_date ? formatDate(book.due_date, { month: 'long', day: 'numeric', year: 'numeric' }) : null;

    await api.asServiceRole.integrations.Core.SendEmail({
      from_name: book.owner_name || 'Shelf',
      to: book.borrower_email,
      subject: subjectLine(t("Reminder: \"{title}\"", { title: book.title })),
      body: appendUnsubscribeLink(renderEmail({
        appUrl,
        preheader: t("A friendly reminder about \"{title}\"", { title: book.title }),
        eyebrow: t("Gentle reminder"),
        heading: t("A reminder from {ownerName}", { ownerName }),
        bodyHtml:
          greeting(book.borrower_name) +
          paragraph(t("Just a friendly reminder about this book, which you borrowed from {ownerName}.", { ownerName: esc(ownerName) })) +
          bookCard({
            title: book.title,
            author: book.author,
            cover: book.cover_image,
            metaHtml: [dueDate ? t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDate) }) : ''],
          }) +
          await depositNote(api, book, 'borrower', kit),
        cta: { label: t("View my borrowed books"), url: `${appUrl}/dashboard?tab=lending` },
        afterCtaHtml: signoff(t("Thanks!")),
        footerNote: channelNote(t, alerted),
      }), book.borrower_email),
    });
    return Response.json({ success: true, sent: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
