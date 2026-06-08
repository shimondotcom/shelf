import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    const allBooks = await base44.asServiceRole.entities.Book.list();
    const overdueBooks = allBooks.filter(b =>
      b.status === 'checked_out' &&
      b.due_date &&
      b.due_date < todayStr &&
      b.borrower_email
    );

    let sent = 0;
    for (const book of overdueBooks) {
      const daysOverdue = Math.floor((today - new Date(book.due_date)) / (1000 * 60 * 60 * 24));
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: book.borrower_email,
        subject: `Friendly reminder: "${book.title}" is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue`,
        body: `Hi ${book.borrower_name || 'there'},\n\nJust a friendly reminder that "${book.title}" was due back on ${new Date(book.due_date).toLocaleDateString()}.\n\nIt is now ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue. Please return it when you get a chance!\n\nThanks,\nShelf 📚`
      });
      sent++;
    }

    return Response.json({ sent, total_overdue: overdueBooks.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});