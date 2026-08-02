import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendEmail({ to, subject, html }) {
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

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { action, extensionRequestId } = body;

    if (action === 'request') {
      // Borrower must be logged in to create the request.
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const { book_id, book_title, library_id, requested_due_date, reason } = body;

      // Use the service role: the borrower needs to read a book that is checked
      // out to them (and its library), which their own RLS scope doesn't allow.
      const book = await base44.asServiceRole.entities.Book.get(book_id);
      const library = await base44.asServiceRole.entities.Library.get(library_id);

      // Opaque one-time token so the lender can approve/reject from the email
      // link without logging in. crypto.randomUUID() is available in Deno.
      const approvalToken = crypto.randomUUID();

      const extensionRequest = await base44.asServiceRole.entities.ExtensionRequest.create({
        book_id,
        book_title,
        library_id,
        borrower_email: user.email,
        borrower_name: user.full_name,
        owner_email: library.owner_email,
        original_due_date: book.due_date,
        requested_due_date,
        reason: reason || '',
        status: 'pending',
        requested_date: new Date().toISOString().split('T')[0],
        approval_token: approvalToken,
      });

      // Send email to library owner with a one-click approve button.
      const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
      const approveUrl = `${appUrl}/extension/${extensionRequest.id}/approve?t=${approvalToken}`;
      const rejectUrl = `${appUrl}/extension/${extensionRequest.id}/reject?t=${approvalToken}`;

      const dueDateFmt = (s) => new Date(s).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

      await sendEmail({
        to: library.owner_email,
        subject: `${user.full_name} needs a little more time with "${book_title}"`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #2c1810; max-width: 520px; margin: 0 auto; padding: 20px; }
              .header { text-align: center; padding: 24px 0 12px; }
              .header img { border-radius: 12px; }
              .request-box { background: #faf5ef; border: 1px solid #e8ddcd; border-radius: 14px; padding: 24px; margin: 20px 0; text-align: center; }
              .request-box h2 { font-size: 19px; margin: 0 0 14px; color: #2c1810; font-family: Georgia, serif; }
              .detail-row { margin: 6px 0; font-size: 14px; color: #555; }
              .detail-label { font-weight: 600; color: #2c1810; }
              .reason { background: #fff; padding: 12px 16px; border-radius: 8px; margin: 14px 0; font-style: italic; color: #666; font-size: 14px; }
              .btn-approve { display: inline-block; padding: 14px 36px; border-radius: 9px; text-decoration: none; font-weight: 600; font-size: 16px; background: #22c55e; color: #ffffff; }
              .btn-decline { display: inline-block; margin-top: 14px; font-size: 13px; color: #888; text-decoration: underline; }
              .footer { text-align: center; margin-top: 28px; padding-top: 18px; border-top: 1px solid #e0d6c7; color: #8a7a6a; font-size: 12px; }
            </style>
          </head>
          <body>
            <div class="header">
              <img src="https://media.base44.com/images/public/69dce11f21a53c36c64f1f25/affd6d008_generated_image.png" alt="Shelf" width="56" height="56" style="border-radius:12px;" />
            </div>
            <div class="request-box">
              <h2>${user.full_name} is asking for more time</h2>
              <div class="detail-row"><span class="detail-label">Book:</span> ${book_title}</div>
              <div class="detail-row"><span class="detail-label">Due now:</span> ${dueDateFmt(book.due_date)}</div>
              <div class="detail-row"><span class="detail-label">Requested until:</span> ${dueDateFmt(requested_due_date)}</div>
              ${reason ? `<div class="reason">"${reason}"</div>` : ''}
              <p style="font-size: 13px; color: #666; margin: 16px 0 20px;">One click — no sign-in needed.</p>
              <a href="${approveUrl}" class="btn-approve">✓ Approve extension</a>
              <br />
              <a href="${rejectUrl}" class="btn-decline">Decline this request</a>
            </div>
            <div class="footer">
              <p>This request will expire in 7 days if not responded to.</p>
            </div>
          </body>
          </html>
        `,
      });

      return Response.json({ success: true, extensionRequestId: extensionRequest.id });
    }

    if (action === 'approve' || action === 'reject') {
      const { token } = body;
      let extensionRequest;
      try {
        extensionRequest = await base44.asServiceRole.entities.ExtensionRequest.get(extensionRequestId);
      } catch {
        extensionRequest = null;
      }
      if (!extensionRequest) {
        return Response.json({ error: 'This extension request could not be found. It may have already been removed.' }, { status: 404 });
      }

      // Authorize: a valid one-click token (from the email) OR the logged-in
      // library owner. The token path lets lenders approve without signing in.
      const oneClick = !!(token && extensionRequest.approval_token && extensionRequest.approval_token === token);
      if (!oneClick) {
        const user = await base44.auth.me();
        if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
        if (extensionRequest.owner_email !== user.email && user.role !== 'admin') {
          return Response.json({ error: 'Unauthorized' }, { status: 403 });
        }
      }

      // Idempotent: if already responded to, just return the existing status.
      if (extensionRequest.status !== 'pending') {
        return Response.json({ success: true, status: extensionRequest.status, alreadyHandled: true });
      }

      if (action === 'approve') {
        // One-click approval must not jump someone queued on the waitlist.
        // A logged-in owner approving from the dashboard is allowed to override.
        if (oneClick) {
          const waitlist = await base44.asServiceRole.entities.Waitlist.filter({ book_id: extensionRequest.book_id });
          if (waitlist.length > 0) {
            return Response.json({ success: true, status: 'waitlist_blocked', waitlist_count: waitlist.length });
          }
        }

        await base44.asServiceRole.entities.ExtensionRequest.update(extensionRequestId, { status: 'approved' });
        await base44.asServiceRole.entities.Book.update(extensionRequest.book_id, { due_date: extensionRequest.requested_due_date });

        const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
        const newDateFmt = new Date(extensionRequest.requested_due_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

        await base44.asServiceRole.integrations.Core.SendEmail({
          to: extensionRequest.borrower_email,
          subject: `Extension approved for "${extensionRequest.book_title}"`,
          body: `
            <html>
            <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2 style="color: #22c55e;">✓ Extension Approved</h2>
              <p>Good news! Your extension request for <strong>${extensionRequest.book_title}</strong> has been approved.</p>
              <p><strong>New Due Date:</strong> ${newDateFmt}</p>
              <p>Please return the book by this date. Enjoy reading!</p>
              <p><a href="${appUrl}/dashboard?tab=borrowed-books" style="display:inline-block;background:#7a3b1a;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;">View my borrowed books</a></p>
            </body>
            </html>
          `,
        });

        return Response.json({ success: true, status: 'approved' });
      } else {
        await base44.asServiceRole.entities.ExtensionRequest.update(extensionRequestId, { status: 'rejected' });

        await sendEmail({
          to: extensionRequest.borrower_email,
          subject: `Extension request for "${extensionRequest.book_title}"`,
          html: `
            <html>
            <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2 style="color: #ef4444;">Extension Request Update</h2>
              <p>Your extension request for <strong>${extensionRequest.book_title}</strong> has been declined.</p>
              <p><strong>Original Due Date:</strong> ${new Date(extensionRequest.original_due_date).toLocaleDateString()}</p>
              <p>Please return the book by the original due date. Thank you!</p>
            </body>
            </html>
          `,
        });

        return Response.json({ success: true, status: 'rejected' });
      }
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});