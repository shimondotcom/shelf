// Generated from functions/handleExtensionRequest.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createHash } from "node:crypto";
import { createClientFromRequest } from "../client.js";
import { paragraph, link, esc } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { alertDate, hasInbox, sendAlert } from "../shared/whatsappAlerts.js";
import { textDewey } from "../shared/requestAnswers.js";
import { lenderOf, runsShelf } from "../shared/household.js";
import { normEmail, personName } from "../shared/groups.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");
const same = (a, b) => (a || "").toLowerCase() === (b || "").toLowerCase();
async function sendEmail({ to, subject, html }) {
  if (!hasInbox(to)) return null;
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
async function tellBorrower(api, kind, request, date) {
  if (!date) return;
  const [book] = await api.asServiceRole.entities.Book.filter({ id: request.book_id });
  await sendAlert(api, request.borrower_email, kind, (lang) => [book?.owner_name || "The owner", request.book_title, alertDate(date, lang)], { key: `${kind}:${request.id}` });
}
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const body = await req.json();
    const { action, extensionRequestId } = body;
    if (action === "request") {
      const user = await api.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const { book_id, requested_due_date, reason } = body;
      if (!book_id || !/^\d{4}-\d{2}-\d{2}$/.test(requested_due_date || "")) {
        return Response.json({ error: "Missing required fields: book_id and requested_due_date" }, { status: 400 });
      }
      const book = (await api.asServiceRole.entities.Book.filter({ id: book_id }))[0];
      if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
      if (book.status !== "checked_out" || normEmail(book.borrower_email) !== normEmail(user.email)) {
        return Response.json({ error: "You are not the borrower of this book." }, { status: 403 });
      }
      const book_title = book.title;
      const library_id = book.library_id;
      const library = library_id ? await api.asServiceRole.entities.Library.get(library_id).catch(() => null) : null;
      const ownerEmail = lenderOf(book, library);
      const fullName = personName(user.full_name || user.username, user.email);
      const earlier = await api.asServiceRole.entities.ExtensionRequest.filter({ book_id, borrower_email: user.email, status: "pending" });
      for (const r of earlier) await api.asServiceRole.entities.ExtensionRequest.update(r.id, { status: "replaced" });
      const approvalToken = crypto.randomUUID();
      const extensionRequest = await api.asServiceRole.entities.ExtensionRequest.create({
        book_id,
        book_title,
        library_id,
        borrower_email: user.email,
        borrower_name: fullName,
        owner_email: ownerEmail,
        original_due_date: book.due_date,
        requested_due_date,
        reason: reason || "",
        status: "pending",
        requested_date: (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
        approval_token: hashToken(approvalToken)
      });
      await sendAlert(api, ownerEmail, "extension_request", (lang) => [fullName, book_title, alertDate(requested_due_date, lang), extensionRequest.id], { key: `extension_request:${extensionRequest.id}` });
      const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
      const approveUrl = `${appUrl}/extension/${extensionRequest.id}/approve?t=${approvalToken}`;
      const rejectUrl = `${appUrl}/extension/${extensionRequest.id}/reject?t=${approvalToken}`;
      const { t, subjectLine, formatDate, renderEmail, bookCard, quote } = emailKit(await emailLang(api, ownerEmail));
      const byText = await textDewey(api, ownerEmail, t, fullName);
      const dueDateFmt = (s) => formatDate(s, { month: "long", day: "numeric", year: "numeric" });
      await sendEmail({
        to: ownerEmail,
        subject: subjectLine(t('{fullName} needs a little more time with "{bookTitle}"', { fullName, bookTitle: book_title })),
        html: renderEmail({
          preheader: t('{fullName} would like to keep "{bookTitle}" until {date}. Approve in one click.', { fullName, bookTitle: book_title, date: dueDateFmt(requested_due_date) }),
          eyebrow: t("Extension request"),
          heading: t("{fullName} is asking for more time", { fullName }),
          bodyHtml: bookCard({
            title: book_title,
            author: book.author,
            cover: book.cover_image,
            metaHtml: [
              book.due_date ? t("Due now: <strong>{date}</strong>", { date: esc(dueDateFmt(book.due_date)) }) : "",
              t("Requested until: <strong>{date}</strong>", { date: esc(dueDateFmt(requested_due_date)) })
            ]
          }) + (reason ? quote(reason, fullName) : "") + paragraph(t("One click, no sign-in needed."), { muted: true, small: true, margin: "0" }),
          cta: { label: t("\u2713 Approve extension"), url: approveUrl },
          afterCtaHtml: paragraph(`${t("Not this time?")} ${link(t("Decline this request"), rejectUrl)}`, { small: true, muted: true, margin: "4px 0 16px" }) + byText
        })
      });
      return Response.json({ success: true, extensionRequestId: extensionRequest.id });
    }
    if (action === "approve" || action === "reject") {
      const { token } = body;
      let extensionRequest;
      try {
        extensionRequest = await api.asServiceRole.entities.ExtensionRequest.get(extensionRequestId);
      } catch {
        extensionRequest = null;
      }
      if (!extensionRequest) {
        return Response.json({ error: "This extension request could not be found. It may have already been removed." }, { status: 404 });
      }
      const oneClick = !!(token && extensionRequest.approval_token && extensionRequest.approval_token === hashToken(token));
      if (!oneClick) {
        const user = await api.auth.me();
        if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
        if (!same(extensionRequest.owner_email, user.email) && user.role !== "admin" && !await runsShelf(api.asServiceRole.entities, user, extensionRequest.owner_email)) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }
      }
      if (extensionRequest.status !== "pending") {
        return Response.json({ success: true, status: extensionRequest.status, alreadyHandled: true });
      }
      if (action === "approve") {
        if (oneClick) {
          const waitlist = await api.asServiceRole.entities.Waitlist.filter({ book_id: extensionRequest.book_id });
          if (waitlist.length > 0) {
            return Response.json({ success: true, status: "waitlist_blocked", waitlist_count: waitlist.length });
          }
        }
        await api.asServiceRole.entities.ExtensionRequest.update(extensionRequestId, { status: "approved" });
        await api.asServiceRole.entities.Book.update(extensionRequest.book_id, { due_date: extensionRequest.requested_due_date });
        const [loan] = await api.asServiceRole.entities.LendingHistory.filter({ book_id: extensionRequest.book_id, status: "out" });
        if (loan) await api.asServiceRole.entities.LendingHistory.update(loan.id, { due_date: extensionRequest.requested_due_date });
        await tellBorrower(api, "extension_approved", extensionRequest, extensionRequest.requested_due_date);
        const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
        const { t, subjectLine, formatDate, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, extensionRequest.borrower_email));
        const [book] = await api.asServiceRole.entities.Book.filter({ id: extensionRequest.book_id });
        const newDateFmt = formatDate(extensionRequest.requested_due_date, { month: "long", day: "numeric", year: "numeric" });
        await api.asServiceRole.integrations.Core.SendEmail({
          to: extensionRequest.borrower_email,
          subject: subjectLine(t('Extension approved for "{bookTitle}"', { bookTitle: extensionRequest.book_title })),
          body: renderEmail({
            appUrl,
            preheader: t('Good news: you can keep "{bookTitle}" until {newDate}.', { bookTitle: extensionRequest.book_title, newDate: newDateFmt }),
            eyebrow: t("Extension approved"),
            heading: t("You\u2019ve got more time"),
            bodyHtml: greeting(extensionRequest.borrower_name) + paragraph(t("Good news! Your extension request has been approved.")) + bookCard({
              title: extensionRequest.book_title,
              author: book?.author,
              cover: book?.cover_image,
              metaHtml: [t("New due date: <strong>{newDate}</strong>", { newDate: esc(newDateFmt) })]
            }) + paragraph(t("Please return the book by this date. Enjoy reading!")),
            cta: { label: t("View my borrowed books"), url: `${appUrl}/dashboard?tab=lending` }
          })
        });
        return Response.json({ success: true, status: "approved" });
      } else {
        await api.asServiceRole.entities.ExtensionRequest.update(extensionRequestId, { status: "rejected" });
        await tellBorrower(api, "extension_declined", extensionRequest, extensionRequest.original_due_date);
        const { t, subjectLine, formatDate, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, extensionRequest.borrower_email));
        const [book] = await api.asServiceRole.entities.Book.filter({ id: extensionRequest.book_id });
        await sendEmail({
          to: extensionRequest.borrower_email,
          subject: subjectLine(t('Extension request for "{bookTitle}"', { bookTitle: extensionRequest.book_title })),
          html: renderEmail({
            preheader: t('Your extension request for "{bookTitle}" was declined.', { bookTitle: extensionRequest.book_title }),
            eyebrow: t("Extension request"),
            heading: t("Extension request update"),
            bodyHtml: greeting(extensionRequest.borrower_name) + paragraph(t("Your extension request for this book has been declined.")) + bookCard({
              title: extensionRequest.book_title,
              author: book?.author,
              cover: book?.cover_image,
              metaHtml: [extensionRequest.original_due_date ? t("Original due date: <strong>{date}</strong>", { date: esc(formatDate(extensionRequest.original_due_date, { month: "long", day: "numeric", year: "numeric" })) }) : ""]
            }) + paragraph(t("Please return the book by the original due date. Thank you!"))
          })
        });
        return Response.json({ success: true, status: "rejected" });
      }
    }
    return Response.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
