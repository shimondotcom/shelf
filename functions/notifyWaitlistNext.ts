import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { firstName, paragraph, strong } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { personName } from "./shared/groups.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, library_id } = await req.json();

    if (!book_id) {
      return Response.json({ error: 'Missing book_id' }, { status: 400 });
    }

    // Get the book details
    const books = await api.entities.Book.filter({ id: book_id });
    if (!books[0]) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    const book = books[0];

    // Get the library to find the owner
    const libraries = await api.entities.Library.filter({ id: library_id || book.library_id });
    if (!libraries[0]) {
      return Response.json({ error: 'Library not found' }, { status: 404 });
    }
    const library = libraries[0];

    // Get waitlist entries for this book, sorted by created_date (first come, first served)
    const waitlist = await api.entities.Waitlist.filter({ book_id: book_id });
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
    const bookUrl = `${Deno.env.get('APP_URL') || 'https://shelf.is'}/book/${book.id}`;
    const { t, subjectLine, renderEmail, bookCard } = emailKit(await emailLang(api, nextPerson.email, user.email));
    const subject = subjectLine(t("\"{title}\" is available, and you're next in line", { title: book.title }));
    const htmlBody = renderEmail({
      preheader: t("You're next in line for \"{title}\" at {libraryName}. First come, first served.", { title: book.title, libraryName: library.name }),
      eyebrow: t("You’re next in line"),
      heading: t("Great news, {nextPersonName}!", { nextPersonName: firstName(nextPerson.name) || t("there") }),
      bodyHtml:
        paragraph(t("A book you've been waiting for is now available to borrow. You're next in line at {libraryName}.", { libraryName: strong(library.name) })) +
        bookCard({ title: book.title, author: book.author, cover: book.cover_image, url: bookUrl }),
      cta: { label: t("Borrow this book"), url: bookUrl },
      afterCtaHtml: paragraph(t("This book is available on a first-come, first-served basis. Reserve it soon to make sure you get it!"), { muted: true, small: true, margin: '16px 0 0' }),
      footerNote: t("You received this email because you joined the waitlist for this book on Shelf."),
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
        html: appendUnsubscribeLink(htmlBody, nextPerson.email),
      }),
    });

    // Mark as notified
    await api.entities.Waitlist.update(nextPerson.id, { notified: true });

    return Response.json({ 
      success: true, 
      message: `Notified ${personName(nextPerson.name, nextPerson.email)}`,
      notified_email: nextPerson.email 
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});