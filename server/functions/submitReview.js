// Generated from functions/submitReview.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink, shouldSkipEmail } from "../shared/emailUnsubscribe.js";
import { paragraph, stars, esc } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { borrowerOfLoan } from "../shared/history.js";
import { hasInbox } from "../shared/whatsappAlerts.js";
import { personName } from "../shared/groups.js";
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
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}
function buildReviewEmail({ kit, recipientName, subtitle, introHtml, bookTitle, rating, comment, ctaUrl, ctaLabel, preheader, noteHtml = "" }) {
  const { t, renderEmail, greeting, bookCard, quote } = kit;
  return renderEmail({
    preheader,
    eyebrow: t("Review"),
    heading: subtitle,
    bodyHtml: greeting(recipientName) + paragraph(introHtml) + stars(rating) + (bookTitle ? bookCard({ title: bookTitle, label: t("For the book") }) : "") + (comment ? quote(comment) : "") + noteHtml,
    cta: { label: ctaLabel, url: ctaUrl }
  });
}
async function stdin_default(req) {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json();
    let { reviewee_email, reviewee_name, book_id, book_title } = body;
    const {
      lending_history_id,
      rating,
      condition_score,
      communication_score,
      returned_on_time,
      comment,
      notification_id
    } = body;
    if (!reviewee_email && lending_history_id) {
      const loan = await borrowerOfLoan(api.asServiceRole.entities, user.email, lending_history_id);
      if (!loan) return Response.json({ error: "Loan not found" }, { status: 404 });
      reviewee_email = loan.borrower_email;
      reviewee_name = loan.borrower_name;
      book_id = loan.book_id;
      book_title = loan.book_title;
    }
    if (!reviewee_email) return Response.json({ error: "Missing reviewee_email" }, { status: 400 });
    if (!rating || rating < 1 || rating > 5) return Response.json({ error: "Rating must be 1-5" }, { status: 400 });
    const reviewer_email = user.email;
    const reviewer_name = user.full_name || "";
    let resolvedHistoryId = lending_history_id || null;
    let resolvedOnTime = returned_on_time;
    if (!resolvedHistoryId && book_id && reviewee_email) {
      try {
        const candidates = await api.asServiceRole.entities.LendingHistory.filter({
          book_id,
          borrower_email: reviewee_email
        });
        const returned = candidates.filter((h) => h.status === "returned_on_time" || h.status === "returned_late").sort(
          (a, b) => new Date(b.returned_date || b.checked_out_date) - new Date(a.returned_date || a.checked_out_date)
        );
        if (returned[0]) resolvedHistoryId = returned[0].id;
      } catch (e) {
        console.error("Failed to resolve lending_history_id:", e.message);
      }
    }
    if (resolvedOnTime === void 0 && resolvedHistoryId) {
      try {
        const h = await api.asServiceRole.entities.LendingHistory.get(resolvedHistoryId);
        resolvedOnTime = (h.days_overdue || 0) === 0;
      } catch (e) {
        resolvedOnTime = true;
      }
    }
    let review;
    if (resolvedHistoryId) {
      try {
        const existing = await api.asServiceRole.entities.Review.filter({
          lending_history_id: resolvedHistoryId
        });
        if (existing[0]) {
          review = await api.asServiceRole.entities.Review.update(existing[0].id, {
            rating,
            condition_score: condition_score || rating,
            communication_score: communication_score || rating,
            returned_on_time: resolvedOnTime !== void 0 ? resolvedOnTime : true,
            comment: comment || ""
          });
        }
      } catch (e) {
        console.error("Duplicate review check failed:", e.message);
      }
    }
    if (!review) {
      review = await api.asServiceRole.entities.Review.create({
        lending_history_id: resolvedHistoryId,
        book_id: book_id || null,
        book_title: book_title || "",
        reviewer_email,
        reviewer_name,
        reviewee_email,
        reviewee_name: reviewee_name || "",
        rating,
        condition_score: condition_score || rating,
        communication_score: communication_score || rating,
        returned_on_time: resolvedOnTime !== void 0 ? resolvedOnTime : true,
        comment: comment || ""
      });
    }
    const notifications = [
      {
        recipient_email: reviewee_email,
        type: "borrower_reviewed",
        title: `${reviewer_name || "A lender"} reviewed you`,
        message: `You received a ${rating}-star review from ${reviewer_name || "a lender"} for "${book_title || "a book"}".`,
        book_id: book_id || null,
        book_title: book_title || "",
        reviewer_email,
        reviewer_name,
        rating,
        read: false
      }
    ];
    if (reviewer_email && reviewer_email !== reviewee_email) {
      notifications.push({
        recipient_email: reviewer_email,
        type: "review_submitted",
        title: "Review submitted",
        message: `Your ${rating}-star review of ${personName(reviewee_name, reviewee_email)} for "${book_title || "a book"}" was recorded.`,
        book_id: book_id || null,
        book_title: book_title || "",
        reviewer_email,
        reviewer_name,
        rating,
        read: false
      });
    }
    await api.asServiceRole.entities.Notification.bulkCreate(notifications);
    if (notification_id) {
      try {
        await api.asServiceRole.entities.Notification.update(notification_id, { rated: true });
      } catch (e) {
        console.error("Failed to mark notification rated:", e.message);
      }
    }
    const pastLoansUrl = `${appUrl}/dashboard?tab=lending`;
    try {
      if (hasInbox(reviewee_email) && !await shouldSkipEmail(api, reviewee_email, "transactional")) {
        const kit = emailKit(await emailLang(api, reviewee_email, reviewer_email));
        const { t, subjectLine } = kit;
        const reviewer = reviewer_name || t("A lender");
        await sendEmail({
          to: reviewee_email,
          subject: subjectLine(t("You received a {rating}-star review on Shelf", { rating })),
          html: buildReviewEmail({
            kit,
            recipientName: reviewee_name,
            subtitle: t("You got a review on Shelf"),
            introHtml: book_title ? t("{reviewer} just left you a {rating}-star review for &ldquo;{bookTitle}&rdquo; on Shelf.", { reviewer: esc(reviewer), rating: esc(rating), bookTitle: esc(book_title) }) : t("{reviewer} just left you a {rating}-star review on Shelf.", { reviewer: esc(reviewer), rating: esc(rating) }),
            preheader: book_title ? t('{reviewer} left you a {rating}-star review for "{bookTitle}".', { reviewer, rating, bookTitle: book_title }) : t("{reviewer} left you a {rating}-star review.", { reviewer, rating }),
            bookTitle: book_title || "",
            rating,
            comment: comment || "",
            ctaUrl: pastLoansUrl,
            ctaLabel: t("See your past loans"),
            noteHtml: paragraph(t("Rated the book yet? You'll find it on your Lending page, under Past loans."))
          })
        });
      }
    } catch (e) {
      console.error("Borrower review email skipped:", e.message);
    }
    if (reviewer_email && reviewer_email !== reviewee_email) {
      try {
        if (hasInbox(reviewer_email) && !await shouldSkipEmail(api, reviewer_email, "transactional")) {
          const kit = emailKit(await emailLang(api, reviewer_email));
          const { t, subjectLine } = kit;
          await sendEmail({
            to: reviewer_email,
            subject: subjectLine(t("Your Shelf review was recorded")),
            html: buildReviewEmail({
              kit,
              recipientName: reviewer_name,
              subtitle: t("Your review was saved"),
              introHtml: book_title ? t("Your {rating}-star review of {revieweeName} for &ldquo;{bookTitle}&rdquo; has been saved on Shelf.", { rating: esc(rating), revieweeName: esc(personName(reviewee_name, reviewee_email, t)), bookTitle: esc(book_title) }) : t("Your {rating}-star review of {revieweeName} has been saved on Shelf.", { rating: esc(rating), revieweeName: esc(personName(reviewee_name, reviewee_email, t)) }),
              preheader: t("Your {rating}-star review of {revieweeName} was saved. Thanks for keeping Shelf friendly.", { rating, revieweeName: personName(reviewee_name, reviewee_email, t) }),
              bookTitle: book_title || "",
              rating,
              comment: "",
              ctaUrl: pastLoansUrl,
              ctaLabel: t("See your past loans")
            })
          });
        }
      } catch (e) {
        console.error("Lender review email skipped:", e.message);
      }
    }
    return Response.json({ review });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
export {
  stdin_default as default
};
