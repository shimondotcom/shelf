import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { renderEmail, paragraph, bookCard, quote, link, esc } from "../../shared/emailLayout.ts";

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
        html: renderEmail({
          preheader: `${user.full_name} would like to keep "${book_title}" until ${dueDateFmt(requested_due_date)}. Approve in one click.`,
          eyebrow: 'Extension request',
          heading: `${user.full_name} is asking for more time`,
          bodyHtml:
            bookCard({
              title: book_title,
              author: book.author,
              cover: book.cover_image,
              metaHtml: [
                `Due now: <strong>${esc(dueDateFmt(book.due_date))}</strong>`,
                `Requested until: <strong>${esc(dueDateFmt(requested_due_date))}</strong>`,
              ],
            }) +
            (reason ? quote(reason, user.full_name) : '') +
            paragraph('One click, no sign-in needed.', { muted: true, small: true, margin: '0' }),
          cta: { label: '✓ Approve extension', url: approveUrl },
          afterCtaHtml: paragraph(`Not this time? ${link('Decline this request', rejectUrl)}`, { small: true, muted: true, margin: '4px 0 0' }),
          footerNote: 'This request will expire in 7 days if not responded to.',
        }),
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
          body: renderEmail({
            appUrl,
            preheader: `Good news: you can keep "${extensionRequest.book_title}" until ${newDateFmt}.`,
            eyebrow: 'Extension approved',
            heading: 'You’ve got more time',
            bodyHtml:
              paragraph(`Good news! Your extension request has been approved.`) +
              bookCard({
                title: extensionRequest.book_title,
                metaHtml: [`New due date: <strong>${esc(newDateFmt)}</strong>`],
              }) +
              paragraph(`Please return the book by this date. Enjoy reading!`),
            cta: { label: 'View my borrowed books', url: `${appUrl}/dashboard?tab=borrowed-books` },
          }),
        });

        return Response.json({ success: true, status: 'approved' });
      } else {
        await base44.asServiceRole.entities.ExtensionRequest.update(extensionRequestId, { status: 'rejected' });

        await sendEmail({
          to: extensionRequest.borrower_email,
          subject: `Extension request for "${extensionRequest.book_title}"`,
          html: renderEmail({
            preheader: `Your extension request for "${extensionRequest.book_title}" was declined.`,
            eyebrow: 'Extension request',
            heading: 'Extension request update',
            bodyHtml:
              paragraph(`Your extension request for this book has been declined.`) +
              bookCard({
                title: extensionRequest.book_title,
                metaHtml: [`Original due date: <strong>${esc(new Date(extensionRequest.original_due_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }))}</strong>`],
              }) +
              paragraph(`Please return the book by the original due date. Thank you!`),
          }),
        });

        return Response.json({ success: true, status: 'rejected' });
      }
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});