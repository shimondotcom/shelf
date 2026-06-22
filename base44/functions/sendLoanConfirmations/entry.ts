import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { book_title, borrower_name, borrower_email, library_id, due_date } = await req.json();

    const dueDateFormatted = due_date
      ? new Date(due_date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
      : null;

    // Look up lender from library
    let lenderEmail = null;
    let lenderName = "your friend";
    if (library_id) {
      const lib = await base44.asServiceRole.entities.Library.get(library_id);
      if (lib) {
        lenderEmail = lib.owner_email;
        lenderName = lib.owner_name || lenderName;
      }
    }

    // Email to borrower
    await base44.asServiceRole.integrations.Core.SendEmail({
      to: borrower_email,
      subject: `You've borrowed "${book_title}" 📚`,
      body: `Hi ${borrower_name || 'there'},\n\nYou've successfully borrowed "${book_title}" from ${lenderName}.\n\n${dueDateFormatted ? `Please return it by ${dueDateFormatted}.` : ''}\n\nIf you need more time, just reach out to ${lenderName} to arrange an extension.\n\nEnjoy the read!\nShelf 📚`,
    });

    // Email to lender
    if (lenderEmail) {
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: lenderEmail,
        subject: `"${book_title}" has been lent to ${borrower_name || borrower_email}`,
        body: `Hi ${lenderName},\n\nYou've lent "${book_title}" to ${borrower_name || borrower_email} (${borrower_email}).\n\n${dueDateFormatted ? `They should return it by ${dueDateFormatted}.` : ''}\n\nWe'll send you both a reminder as the due date approaches.\n\nShelf 📚`,
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});