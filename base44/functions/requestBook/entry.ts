import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { activeMembership } from "../../shared/groups.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendRequestEmail({ to, ownerName, borrowerName, bookTitle, appUrl, phone, phoneType }) {
  const dashboardUrl = `${appUrl || 'https://shelf.is'}/dashboard?tab=requests`;
  const phoneLine = phone
    ? `<p>You can reach them at <strong>${phone}</strong>${phoneType === 'whatsapp' ? ' (WhatsApp)' : ''}.</p>`
    : '';
  const html = `
    <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #2b2018;">
      <h2 style="font-family: Georgia, serif; color: #7a3b1a;">📚 New borrow request</h2>
      <p>Hi ${ownerName || 'there'},</p>
      <p><strong>${borrowerName}</strong> would like to borrow <strong>"${bookTitle}"</strong> from your shelf.</p>
      ${phoneLine}
      <p>Approve or decline the request from your dashboard:</p>
      <p><a href="${dashboardUrl}" style="display:inline-block; background:#7a3b1a; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none;">Review request</a></p>
      <p style="color:#8a7a6a; font-size:13px; margin-top:24px;">— Shelf</p>
    </div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({ from: RESEND_FROM, to, subject: `${borrowerName} wants to borrow "${bookTitle}"`, html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}

async function sendBorrowerConfirmationEmail({ to, borrowerName, ownerName, bookTitle, appUrl }) {
  const dashboardUrl = `${appUrl || 'https://shelf.is'}/dashboard?tab=borrowed-books`;
  const html = `
    <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #2b2018;">
      <h2 style="font-family: Georgia, serif; color: #7a3b1a;">📚 Request sent</h2>
      <p>Hi ${borrowerName || 'there'},</p>
      <p>Your request to borrow <strong>"${bookTitle}"</strong> from <strong>${ownerName || 'the owner'}</strong> has been sent.</p>
      <p>You'll be notified once they approve or decline it. You can track your requests from your dashboard:</p>
      <p><a href="${dashboardUrl}" style="display:inline-block; background:#7a3b1a; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none;">View my requests</a></p>
      <p style="color:#8a7a6a; font-size:13px; margin-top:24px;">— Shelf</p>
    </div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({ from: RESEND_FROM, to, subject: `Your request to borrow "${bookTitle}" was sent`, html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}

// Borrower-initiated flow. Instead of immediately checking the book out, this
// creates a PENDING LendingRequest and notifies the owner so they can approve
// or reject it. The book is NOT checked out until the owner approves.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, borrower_name, borrower_email, due_date, notes, group_id } = await req.json();

    if (!book_id || !borrower_email) {
      return Response.json({ error: 'Missing required fields: book_id and borrower_email' }, { status: 400 });
    }

    // Requests that come from a group page must come from a member of that group.
    if (group_id && !(await activeMembership(base44, group_id, user.email))) {
      return Response.json({ error: 'You are not a member of this group.' }, { status: 403 });
    }

    const books = await base44.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (book.status !== 'available') {
      return Response.json({ error: 'This book is no longer available to borrow.' }, { status: 409 });
    }

    // Resolve the owner from the book, falling back to the library.
    let ownerEmail = book.owner_email;
    let ownerName = book.owner_name;
    if ((!ownerEmail || !ownerName) && book.library_id) {
      const lib = await base44.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
      if (lib) {
        ownerEmail = ownerEmail || lib.owner_email;
        ownerName = ownerName || lib.owner_name;
      }
    }

    const borrowerName = borrower_name || user.full_name || borrower_email;
    const todayStr = new Date().toISOString().split('T')[0];

    // Avoid duplicate pending requests from the same borrower for the same book.
    const existing = await base44.asServiceRole.entities.LendingRequest.filter({
      book_id,
      requester_email: borrower_email,
      status: 'pending',
    });
    if (existing.length > 0) {
      return Response.json({ error: 'You already have a pending request for this book.' }, { status: 409 });
    }

    const request = await base44.asServiceRole.entities.LendingRequest.create({
      book_id,
      book_title: book.title,
      library_id: book.library_id,
      requester_email: borrower_email,
      requester_name: borrowerName,
      requester_phone: user.phone_number || null,
      requester_phone_type: user.phone_type || null,
      owner_email: ownerEmail,
      owner_name: ownerName,
      status: 'pending',
      requested_date: todayStr,
      due_date: due_date || null,
      notes: notes || null,
    });

    // Notify the owner that someone REQUESTED to borrow (not that it was lent).
    if (ownerEmail) {
      await base44.asServiceRole.entities.Notification.create({
        recipient_email: ownerEmail,
        type: 'borrow_requested',
        title: 'New borrow request',
        message: `${borrowerName} requested to borrow "${book.title}". Approve or decline it from your dashboard.`,
        book_id,
        book_title: book.title,
        read: false,
      });

      // Also email the owner so they don't have to be in the app to see it.
      await sendRequestEmail({
        to: ownerEmail,
        ownerName,
        borrowerName,
        bookTitle: book.title,
        appUrl: Deno.env.get("BASE44_APP_URL"),
        phone: user.phone_number,
        phoneType: user.phone_type,
      }).catch((e) => console.error('Failed to send borrow request email', e?.message));
    }

    // Confirmation email to the borrower so they know the request went through.
    if (borrower_email) {
      await sendBorrowerConfirmationEmail({
        to: borrower_email,
        borrowerName,
        ownerName,
        bookTitle: book.title,
        appUrl: Deno.env.get("BASE44_APP_URL"),
      }).catch((e) => console.error('Failed to send borrower confirmation email', e?.message));
    }

    return Response.json({ request });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});