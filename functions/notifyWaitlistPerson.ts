import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { runsBook } from "./shared/household.ts";
import { alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";

// Lets a book's owner tell ONE person on the waitlist that the book is free
// (the "Notify" button in WaitlistList). The bulk version, notifyWaitlist, is
// internal-only and is fired by the book status hook.
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const me = await api.auth.me();
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { waitlist_id } = await req.json();
    if (!waitlist_id) return Response.json({ error: 'waitlist_id is required' }, { status: 400 });

    const entry = await api.asServiceRole.entities.Waitlist.get(waitlist_id);
    if (!entry) return Response.json({ error: 'Waitlist entry not found' }, { status: 404 });

    const book = entry.book_id ? await api.asServiceRole.entities.Book.get(entry.book_id) : null;
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (!(await runsBook(api.asServiceRole.entities, me, book)) && me.role !== 'admin') {
      return Response.json({ error: 'Only the book owner can notify the waitlist' }, { status: 403 });
    }

    const title = book.title || entry.book_title || 'A book';
    const alerted = await sendAlert(api, entry.email, 'book_back', [title, `${appUrl}/book/${book.id}`], { key: `book_back:${entry.id}` });
    if (!(await alsoEmail(api, entry.email, alerted))) {
      await api.asServiceRole.entities.Waitlist.update(entry.id, { notified: true });
      return Response.json({ success: true });
    }
    const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, entry.email, me.email));
    const html = appendUnsubscribeLink(renderEmail({
      preheader: t("\"{title}\" is available to borrow. Request it before someone else does.", { title }),
      eyebrow: t("Waitlist"),
      heading: t("Good news: it’s available"),
      bodyHtml:
        greeting(entry.name) +
        paragraph(t("A book you were waiting for is now available to borrow.")) +
        bookCard({ title, author: book.author, cover: book.cover_image }) +
        paragraph(t("Head to Shelf to request it before someone else does!")),
      cta: { label: t("Request this book"), url: `${appUrl}/book/${book.id}` },
      footerNote: channelNote(t, alerted),
    }), entry.email);

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
      body: JSON.stringify({ from: RESEND_FROM, to: entry.email, subject: subjectLine(t("\"{title}\" is now available on Shelf!", { title })), html }),
    });
    if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);

    await api.asServiceRole.entities.Waitlist.update(entry.id, { notified: true });
    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
