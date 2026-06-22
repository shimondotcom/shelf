import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    // Date 3 days from now
    const soonDate = new Date(today);
    soonDate.setDate(soonDate.getDate() + 3);
    const soonStr = soonDate.toISOString().split('T')[0];

    const allBooks = await base44.asServiceRole.entities.Book.list();
    const checkedOut = allBooks.filter(b => b.status === 'checked_out' && b.due_date && b.borrower_email);

    // Load all libraries once for lender email lookups
    const allLibraries = await base44.asServiceRole.entities.Library.list();
    const libraryMap = {};
    for (const lib of allLibraries) libraryMap[lib.id] = lib;

    let sent = 0;

    for (const book of checkedOut) {
      const lib = libraryMap[book.library_id];
      const lenderEmail = lib?.owner_email;
      const lenderName = lib?.owner_name || "your friend";
      const dueDateFormatted = new Date(book.due_date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

      if (book.due_date === soonStr) {
        // Upcoming reminder — 3 days before due
        const emailBody = `Hi ${book.borrower_name || 'there'},\n\nJust a heads-up that "${book.title}" is due back in 3 days, on ${dueDateFormatted}.\n\nIf you need more time, just reach out to ${lenderName} to arrange an extension.\n\nHappy reading!\nShelf 📚`;
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: book.borrower_email,
          subject: `Reminder: "${book.title}" is due back in 3 days`,
          body: emailBody,
        });
        sent++;

        if (lenderEmail) {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: lenderEmail,
            subject: `"${book.title}" is due back from ${book.borrower_name || book.borrower_email} in 3 days`,
            body: `Hi ${lenderName},\n\nJust to let you know, "${book.title}" is due back from ${book.borrower_name || book.borrower_email} in 3 days, on ${dueDateFormatted}.\n\nShelf 📚`,
          });
          sent++;
        }

      } else if (book.due_date < todayStr) {
        // Overdue reminder
        const daysOverdue = Math.floor((today - new Date(book.due_date)) / (1000 * 60 * 60 * 24));
        const overdueBody = `Hi ${book.borrower_name || 'there'},\n\n"${book.title}" was due back on ${dueDateFormatted} — that's ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} ago.\n\nPlease return it when you get a chance, or reach out to ${lenderName} to arrange an extension.\n\nThanks!\nShelf 📚`;
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: book.borrower_email,
          subject: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue`,
          body: overdueBody,
        });
        sent++;

        if (lenderEmail) {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: lenderEmail,
            subject: `"${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue — borrowed by ${book.borrower_name || book.borrower_email}`,
            body: `Hi ${lenderName},\n\n"${book.title}" borrowed by ${book.borrower_name || book.borrower_email} is now ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue (was due ${dueDateFormatted}).\n\nShelf 📚`,
          });
          sent++;
        }
      }
    }

    return Response.json({ sent, checked_out_total: checkedOut.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});