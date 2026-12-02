import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { renderEmail, paragraph, bookCard, strong } from "../../shared/emailLayout.ts";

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
    const subject = `"${book.title}" is available, and you're next in line`;
    const htmlBody = renderEmail({
      preheader: `You're next in line for "${book.title}" at ${library.name}. First come, first served.`,
      eyebrow: 'You’re next in line',
      heading: `Great news, ${nextPerson.name || nextPerson.email.split('@')[0]}!`,
      bodyHtml:
        paragraph(`A book you've been waiting for is now available to borrow. You're next in line at ${strong(library.name)}.`) +
        bookCard({ title: book.title, author: book.author, cover: book.cover_image, url: bookUrl }),
      cta: { label: 'Borrow this book', url: bookUrl },
      afterCtaHtml: paragraph(`This book is available on a first-come, first-served basis. Reserve it soon to make sure you get it!`, { muted: true, small: true, margin: '16px 0 0' }),
      footerNote: `You received this email because you joined the waitlist for this book on Shelf.`,
    });

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "Shelf <hello@shelf.is>",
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