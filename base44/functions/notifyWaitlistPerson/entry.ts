import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, greeting, paragraph, bookCard } from "../../shared/emailLayout.ts";

// Lets a book's owner tell ONE person on the waitlist that the book is free
// (the "Notify" button in WaitlistList). The bulk version, notifyWaitlist, is
// internal-only and is fired by the book status hook.
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { waitlist_id } = await req.json();
    if (!waitlist_id) return Response.json({ error: 'waitlist_id is required' }, { status: 400 });

    const entry = await base44.asServiceRole.entities.Waitlist.get(waitlist_id);
    if (!entry) return Response.json({ error: 'Waitlist entry not found' }, { status: 404 });

    const book = entry.book_id ? await base44.asServiceRole.entities.Book.get(entry.book_id) : null;
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (book.owner_email !== me.email && me.role !== 'admin') {
      return Response.json({ error: 'Only the book owner can notify the waitlist' }, { status: 403 });
    }

    const title = book.title || entry.book_title || 'A book';
    const html = appendUnsubscribeLink(renderEmail({
      preheader: `"${title}" is available to borrow. Request it before someone else does.`,
      eyebrow: 'Waitlist',
      heading: 'Good news: it’s available',
      bodyHtml:
        greeting(entry.name) +
        paragraph(`A book you were waiting for is now available to borrow.`) +
        bookCard({ title, author: book.author, cover: book.cover_image }) +
        paragraph(`Head to Shelf to request it before someone else does!`),
      cta: { label: 'Open Shelf', url: `${appUrl}/book/${book.id}` },
    }), entry.email);

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
      body: JSON.stringify({ from: RESEND_FROM, to: entry.email, subject: `"${title}" is now available on Shelf!`, html }),
    });
    if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);

    await base44.asServiceRole.entities.Waitlist.update(entry.id, { notified: true });
    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
