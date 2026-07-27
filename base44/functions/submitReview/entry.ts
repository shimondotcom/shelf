import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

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

    // Persist the review (service role so the function owns the write even
    // though RLS on Review would also allow the reviewer themselves).
    const review = await base44.asServiceRole.entities.Review.create({
      lending_history_id: lending_history_id || null,
      book_id: book_id || null,
      book_title: book_title || '',
      reviewer_email,
      reviewer_name,
      reviewee_email,
      reviewee_name: reviewee_name || '',
      rating,
      condition_score: condition_score || rating,
      communication_score: communication_score || rating,
      returned_on_time: returned_on_time !== undefined ? returned_on_time : true,
      comment: comment || '',
    });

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

    // Best-effort email to both parties. SendEmail only reaches registered
    // users; for anyone not registered yet, the in-app notification above is
    // the durable record they'll see on signup — so a failed send is fine.
    const emailSubject = `You received a ${rating}-star review on Shelf`;
    const emailBody = `Hi ${reviewee_name || 'there'},\n\n${reviewer_name || 'A lender'} just left you a ${rating}-star review${book_title ? ` for "${book_title}"` : ''} on Shelf.${comment ? `\n\nTheir note: "${comment}"` : ''}\n\n— The Shelf Team`;
    try {
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: reviewee_email,
        subject: emailSubject,
        body: emailBody,
      });
    } catch (e) {
      console.error('Borrower review email skipped:', e.message);
    }
    if (reviewer_email && reviewer_email !== reviewee_email) {
      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: reviewer_email,
          subject: 'Your Shelf review was recorded',
          body: `Hi ${reviewer_name || 'there'},\n\nYour ${rating}-star review of ${reviewee_name || reviewee_email}${book_title ? ` for "${book_title}"` : ''} has been saved.\n\n— The Shelf Team`,
        });
      } catch (e) {
        console.error('Lender review email skipped:', e.message);
      }
    }

    return Response.json({ review });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}