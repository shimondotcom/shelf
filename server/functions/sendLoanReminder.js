// Generated from functions/sendLoanReminder.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink, shouldSkipEmail } from "../shared/emailUnsubscribe.js";
import { paragraph, esc } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { depositNote } from "../shared/deposits.js";
import { alertDate, alsoEmail, channelNote, sendAlert } from "../shared/whatsappAlerts.js";
import { runsBook } from "../shared/household.js";
import { keepReminder, onShabbat } from "../shared/shabbat.js";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { book_id } = await req.json();
    const book = (await api.asServiceRole.entities.Book.filter({ id: book_id || "" }))[0];
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    if (!await runsBook(api.asServiceRole.entities, user, book) && user.role !== "admin") {
      return Response.json({ error: "You can only email people who are borrowing your books" }, { status: 403 });
    }
    if (book.status !== "checked_out" || !book.borrower_email) {
      return Response.json({ error: "This book is not currently lent out." }, { status: 409 });
    }
    if (await shouldSkipEmail(api, book.borrower_email, "transactional")) {
      return Response.json({ skipped: "unsubscribed" });
    }
    if (await onShabbat(api.asServiceRole.entities, book.borrower_email)) {
      await keepReminder(api.asServiceRole.entities, book.borrower_email, "sendLoanReminder", { at: (/* @__PURE__ */ new Date()).toISOString(), lender: user.email, book_id: book.id });
      return Response.json({ success: true, sent: "later" });
    }
    const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    let alerted = false;
    if (book.due_date) {
      alerted = await sendAlert(
        api,
        book.borrower_email,
        book.due_date < today ? "overdue" : "due_soon",
        (lang) => [book.title, book.owner_name || user.full_name || "a friend", alertDate(book.due_date, lang)],
        { key: `reminder:${book.id}:${today}` }
      );
    }
    if (!await alsoEmail(api, book.borrower_email, alerted)) return Response.json({ success: true, sent: alerted });
    const kit = emailKit(await emailLang(api, book.borrower_email, user.email));
    const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, signoff } = kit;
    const ownerName = book.owner_name || user.full_name || t("your friend");
    const dueDate = book.due_date ? formatDate(book.due_date, { month: "long", day: "numeric", year: "numeric" }) : null;
    await api.asServiceRole.integrations.Core.SendEmail({
      from_name: book.owner_name || "Shelf",
      to: book.borrower_email,
      subject: subjectLine(t('Reminder: "{title}"', { title: book.title })),
      body: appendUnsubscribeLink(renderEmail({
        appUrl,
        preheader: t('A friendly reminder about "{title}"', { title: book.title }),
        eyebrow: t("Gentle reminder"),
        heading: t("A reminder from {ownerName}", { ownerName }),
        bodyHtml: greeting(book.borrower_name) + paragraph(t("Just a friendly reminder about this book, which you borrowed from {ownerName}.", { ownerName: esc(ownerName) })) + bookCard({
          title: book.title,
          author: book.author,
          cover: book.cover_image,
          metaHtml: [dueDate ? t("Due back <strong>{dueDate}</strong>", { dueDate: esc(dueDate) }) : ""]
        }) + await depositNote(api, book, "borrower", kit),
        cta: { label: t("View my borrowed books"), url: `${appUrl}/dashboard?tab=lending` },
        afterCtaHtml: signoff(t("Thanks!")),
        footerNote: channelNote(t, alerted)
      }), book.borrower_email)
    });
    return Response.json({ success: true, sent: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
