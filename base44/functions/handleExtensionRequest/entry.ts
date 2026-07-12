import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelfshare.org>";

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
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, extensionRequestId } = body;

    if (action === 'request') {
      const { book_id, book_title, library_id, requested_due_date, reason } = body;
      
      // Use the service role: the borrower needs to read a book that is checked
      // out to them (and its library), which their own RLS scope doesn't allow.
      const book = await base44.asServiceRole.entities.Book.get(book_id);
      const library = await base44.asServiceRole.entities.Library.get(library_id);
      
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
      });

      // Send email to library owner
      const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
      const approveUrl = `${appUrl}/extension/${extensionRequest.id}/approve`;
      const rejectUrl = `${appUrl}/extension/${extensionRequest.id}/reject`;

      await sendEmail({
        to: library.owner_email,
        subject: `${user.full_name} requested a loan extension for "${book_title}"`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { text-align: center; padding: 30px 0; border-bottom: 2px solid #f0f0f0; }
              .header h1 { font-size: 28px; color: #8B4513; margin: 0; }
              .request-box { background: #f9f9f9; border-radius: 12px; padding: 24px; margin: 24px 0; }
              .request-box h2 { font-size: 18px; margin: 0 0 12px; color: #2c1810; }
              .detail-row { margin: 8px 0; font-size: 14px; }
              .detail-label { font-weight: 600; color: #555; }
              .reason { background: white; padding: 12px; border-radius: 8px; margin: 12px 0; font-style: italic; color: #666; }
              .actions { text-align: center; margin: 24px 0; }
              .btn { display: inline-block; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 0 8px; }
              .btn-approve { background: #22c55e; color: white; }
              .btn-reject { background: #ef4444; color: white; }
              .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0; color: #888; font-size: 12px; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>📚 Extension Request</h1>
            </div>
            <div class="request-box">
              <h2>${user.full_name} is requesting more time</h2>
              <div class="detail-row"><span class="detail-label">Book:</span> ${book_title}</div>
              <div class="detail-row"><span class="detail-label">Current Due Date:</span> ${new Date(book.due_date).toLocaleDateString()}</div>
              <div class="detail-row"><span class="detail-label">Requested New Due Date:</span> ${new Date(requested_due_date).toLocaleDateString()}</div>
              ${reason ? `<div class="reason">"${reason}"</div>` : ''}
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin: 24px auto 0;">
                <tr>
                  <td style="padding: 0 6px;">
                    <a href="${approveUrl}" style="display: inline-block; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; background: #22c55e; color: #ffffff;">&#10003; Approve</a>
                  </td>
                  <td style="padding: 0 6px;">
                    <a href="${rejectUrl}" style="display: inline-block; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; background: #ef4444; color: #ffffff;">&#10007; Decline</a>
                  </td>
                </tr>
              </table>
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
      let extensionRequest;
      try {
        extensionRequest = await base44.asServiceRole.entities.ExtensionRequest.get(extensionRequestId);
      } catch {
        extensionRequest = null;
      }
      if (!extensionRequest) {
        return Response.json({ error: 'This extension request could not be found. It may have already been removed.' }, { status: 404 });
      }

      // Verify the user is the library owner
      const library = await base44.asServiceRole.entities.Library.get(extensionRequest.library_id);
      if (library.owner_email !== user.email) {
        return Response.json({ error: 'Unauthorized' }, { status: 403 });
      }

      // Idempotent: if already responded to, just return the existing status.
      if (extensionRequest.status !== 'pending') {
        return Response.json({ success: true, status: extensionRequest.status, alreadyHandled: true });
      }

      await base44.asServiceRole.entities.ExtensionRequest.update(extensionRequestId, {
        status: action === 'approve' ? 'approved' : 'rejected',
      });

      if (action === 'approve') {
        // Update the book's due date
        await base44.asServiceRole.entities.Book.update(extensionRequest.book_id, {
          due_date: extensionRequest.requested_due_date,
        });

        // Notify borrower
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: extensionRequest.borrower_email,
          subject: `Extension approved for "${extensionRequest.book_title}"`,
          body: `
            <html>
            <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2 style="color: #22c55e;">✓ Extension Approved</h2>
              <p>Good news! Your extension request for <strong>${extensionRequest.book_title}</strong> has been approved.</p>
              <p><strong>New Due Date:</strong> ${new Date(extensionRequest.requested_due_date).toLocaleDateString()}</p>
              <p>Please return the book by this date. Enjoy reading!</p>
            </body>
            </html>
          `,
        });
      } else {
        // Notify borrower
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
      }

      return Response.json({ success: true, status: action === 'approve' ? 'approved' : 'rejected' });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});