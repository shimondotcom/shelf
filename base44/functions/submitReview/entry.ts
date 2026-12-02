import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, greeting, paragraph, bookCard, quote, stars, esc } from "../../shared/emailLayout.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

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
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}

// Branded review email built on the shared Shelf layout. Includes a CTA button
// so the recipient can jump straight to where the review is visible.
// `introHtml` is trusted HTML (callers escape dynamic values).
function buildReviewEmail({ recipientName, subtitle, introHtml, bookTitle, rating, comment, ctaUrl, ctaLabel, preheader }) {
  return renderEmail({
    preheader,
    eyebrow: 'Review',
    heading: subtitle,
    bodyHtml:
      greeting(recipientName) +
      paragraph(introHtml) +
      stars(rating) +
      (bookTitle ? bookCard({ title: bookTitle, label: 'For the book' }) : '') +
      (comment ? quote(comment) : ''),
    cta: { label: ctaLabel, url: ctaUrl },
  });
}

// Records a lender's review of a borrower and notifies both parties.
// In-app notifications are written via the service role keyed by email, so a
// borrower who wasn't registered at review time will still see the
// notification once they sign up with that email.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const {
      reviewee_email,
      reviewee_name,
      book_id,
      book_title,
      lending_history_id,
      rating,
      condition_score,
      communication_score,
      returned_on_time,
      comment,
      notification_id,
    } = body;

    if (!reviewee_email) return Response.json({ error: 'Missing reviewee_email' }, { status: 400 });
    if (!rating || rating < 1 || rating > 5) return Response.json({ error: 'Rating must be 1-5' }, { status: 400 });

    const reviewer_email = user.email;
    const reviewer_name = user.full_name || '';

    // Resolve the loan this review belongs to so the loan shows as already
    // reviewed and can't be rated twice from another entry point (e.g. the
    // "book returned" notification then the book page's lending history).
    // Callers may pass lending_history_id directly (book page) or just
    // book_id + reviewee_email (notification), in which case we find the most
    // recent returned loan for that borrower/book.
    let resolvedHistoryId = lending_history_id || null;
    let resolvedOnTime = returned_on_time;
    if (!resolvedHistoryId && book_id && reviewee_email) {
      try {
        const candidates = await base44.asServiceRole.entities.LendingHistory.filter({
          book_id,
          borrower_email: reviewee_email,
        });
        const returned = candidates
          .filter((h) => h.status === "returned_on_time" || h.status === "returned_late")
          .sort(
            (a, b) =>
              new Date(b.returned_date || b.checked_out_date) -
              new Date(a.returned_date || a.checked_out_date)
          );
        if (returned[0]) resolvedHistoryId = returned[0].id;
      } catch (e) {
        console.error("Failed to resolve lending_history_id:", e.message);
      }
    }
    // Derive "on time" from the loan's days_overdue when the caller didn't
    // specify it (the streamlined rating UI doesn't capture it).
    if (resolvedOnTime === undefined && resolvedHistoryId) {
      try {
        const h = await base44.asServiceRole.entities.LendingHistory.get(resolvedHistoryId);
        resolvedOnTime = (h.days_overdue || 0) === 0;
      } catch (e) {
        resolvedOnTime = true;
      }
    }

    // De-dupe: if a review already exists for this loan, update it instead of
    // creating a second record (re-rating the same loan from another entry point).
    let review;
    if (resolvedHistoryId) {
      try {
        const existing = await base44.asServiceRole.entities.Review.filter({
          lending_history_id: resolvedHistoryId,
        });
        if (existing[0]) {
          review = await base44.asServiceRole.entities.Review.update(existing[0].id, {
            rating,
            condition_score: condition_score || rating,
            communication_score: communication_score || rating,
            returned_on_time: resolvedOnTime !== undefined ? resolvedOnTime : true,
            comment: comment || "",
          });
        }
      } catch (e) {
        console.error("Duplicate review check failed:", e.message);
      }
    }

    // Persist the review (service role so the function owns the write even
    // though RLS on Review would also allow the reviewer themselves).
    if (!review) {
      review = await base44.asServiceRole.entities.Review.create({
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
        returned_on_time: resolvedOnTime !== undefined ? resolvedOnTime : true,
        comment: comment || "",
      });
    }

    // In-app notifications to BOTH parties, keyed by email so they resolve
    // whenever that person is (or becomes) a registered user.
    const notifications = [
      {
        recipient_email: reviewee_email,
        type: 'borrower_reviewed',
        title: `${reviewer_name || 'A lender'} reviewed you`,
        message: `You received a ${rating}-star review from ${reviewer_name || 'a lender'} for "${book_title || 'a book'}".`,
        book_id: book_id || null,
        book_title: book_title || '',
        reviewer_email,
        reviewer_name,
        rating,
        read: false,
      },
    ];
    if (reviewer_email && reviewer_email !== reviewee_email) {
      notifications.push({
        recipient_email: reviewer_email,
        type: 'review_submitted',
        title: 'Review submitted',
        message: `Your ${rating}-star review of ${reviewee_name || reviewee_email} for "${book_title || 'a book'}" was recorded.`,
        book_id: book_id || null,
        book_title: book_title || '',
        reviewer_email,
        reviewer_name,
        rating,
        read: false,
      });
    }
    await base44.asServiceRole.entities.Notification.bulkCreate(notifications);

    // Mark the originating "book returned" notification as rated, if provided.
    if (notification_id) {
      try {
        await base44.asServiceRole.entities.Notification.update(notification_id, { rated: true });
      } catch (e) {
        console.error('Failed to mark notification rated:', e.message);
      }
    }

    // Best-effort email to both parties, sent via Resend with the branded
    // HTML template used across Shelf's transactional emails. Each message
    // includes a button linking to the recipient's profile, where their
    // borrower reviews are visible. A review is a direct consequence of a
    // loan the recipient participated in, so we treat it as transactional —
    // it is still sent to users who opted out of marketing digests.
    const profileUrl = `${appUrl}/profile`;
    try {
      if (!(await shouldSkipEmail(base44, reviewee_email, "transactional"))) {
        await sendEmail({
          to: reviewee_email,
          subject: `You received a ${rating}-star review on Shelf`,
          html: buildReviewEmail({
            recipientName: reviewee_name,
            subtitle: 'You got a review on Shelf',
            introHtml: `${esc(reviewer_name || 'A lender')} just left you a ${esc(rating)}-star review${book_title ? ` for &ldquo;${esc(book_title)}&rdquo;` : ''} on Shelf.`,
            preheader: `${reviewer_name || 'A lender'} left you a ${rating}-star review${book_title ? ` for "${book_title}"` : ''}.`,
            bookTitle: book_title || '',
            rating,
            comment: comment || '',
            ctaUrl: profileUrl,
            ctaLabel: 'See your reviews',
          }),
        });
      }
    } catch (e) {
      console.error('Borrower review email skipped:', e.message);
    }
    if (reviewer_email && reviewer_email !== reviewee_email) {
      try {
        if (!(await shouldSkipEmail(base44, reviewer_email, "transactional"))) {
          await sendEmail({
            to: reviewer_email,
            subject: 'Your Shelf review was recorded',
            html: buildReviewEmail({
              recipientName: reviewer_name,
              subtitle: 'Your review was saved',
              introHtml: `Your ${esc(rating)}-star review of ${esc(reviewee_name || reviewee_email)}${book_title ? ` for &ldquo;${esc(book_title)}&rdquo;` : ''} has been saved on Shelf.`,
              preheader: `Your ${rating}-star review of ${reviewee_name || reviewee_email} was saved. Thanks for keeping Shelf friendly.`,
              bookTitle: book_title || '',
              rating,
              comment: '',
              ctaUrl: `${appUrl}/dashboard`,
              ctaLabel: 'Go to your Shelf',
            }),
          });
        }
      } catch (e) {
        console.error('Lender review email skipped:', e.message);
      }
    }

    return Response.json({ review });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}