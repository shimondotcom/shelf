import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, library_id } = await req.json();

    if (!book_id) {
      return Response.json({ error: 'Missing book_id' }, { status: 400 });
    }

    // Get the book details
    const books = await base44.entities.Book.filter({ id: book_id });
    if (!books[0]) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    const book = books[0];

    // Get the library to find the owner
    const libraries = await base44.entities.Library.filter({ id: library_id || book.library_id });
    if (!libraries[0]) {
      return Response.json({ error: 'Library not found' }, { status: 404 });
    }
    const library = libraries[0];

    // Get waitlist entries for this book, sorted by created_date (first come, first served)
    const waitlist = await base44.entities.Waitlist.filter({ book_id: book_id });
    waitlist.sort((a, b) => new Date(a.created_date) - new Date(b.created_date));

    // Find the first person who hasn't been notified
    const nextPerson = waitlist.find(w => !w.notified);

    if (!nextPerson) {
      return Response.json({ 
        success: true, 
        message: 'No one is waiting for this book' 
      });
    }

    // Send email notification directly via Resend
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    const bookUrl = `${Deno.env.get('BASE44_APP_URL')}/book/${book.id}`;
    const subject = `${book.title} is now available!`;
    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { text-align: center; padding: 30px 0; border-bottom: 2px solid #f0f0f0; margin-bottom: 30px; }
    .header h1 { font-size: 28px; color: #8B4513; margin: 0; font-family: Georgia, serif; }
    .content { background: #f5f0eb; border-radius: 12px; padding: 24px; margin: 24px 0; }
    .cta-button { display: inline-block; background: #8B4513; color: white !important; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 20px 0; }
    .footer { text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; color: #888; font-size: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>Shelf</h1>
    <p>Share books with friends</p>
  </div>
  <div class="content">
    <h2>Great news, ${nextPerson.name || nextPerson.email.split('@')[0]}! 📚</h2>
    <p><strong>${book.title}</strong> ${book.author ? 'by ' + book.author : ''} is now available to borrow!</p>
    <p>You're next in line at <strong>${library.name}</strong>.</p>
    <div style="text-align:center;">
      <a href="${bookUrl}" class="cta-button">Borrow This Book →</a>
    </div>
    <p style="margin-top:20px;font-size:14px;color:#666;">This book is available on a first-come, first-served basis. Reserve it soon to ensure you get it!</p>
  </div>
  <div class="footer">
    <p>You received this email because you joined the waitlist for this book on Shelf.</p>
  </div>
</body>
</html>
    `;

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "Shelf <hello@shelfshare.org>",
        to: nextPerson.email,
        subject,
        html: htmlBody,
      }),
    });

    // Mark as notified
    await base44.entities.Waitlist.update(nextPerson.id, { notified: true });

    return Response.json({ 
      success: true, 
      message: `Notified ${nextPerson.name || nextPerson.email}`,
      notified_email: nextPerson.email 
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});