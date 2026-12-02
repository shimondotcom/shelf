import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { renderEmail, paragraph, sectionTitle, coverGrid, subheading, divider, esc } from "../../shared/emailLayout.ts";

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
  // Retired: new-book notifications are now delivered exclusively through the
  // Weekly Shelf Digest (sendWeeklyDigest). This endpoint is a no-op so it can
  // never send a duplicate per-friend email, even if triggered accidentally.
  return Response.json({ success: true, disabled: true, reason: 'Handled by the weekly digest' });

  // eslint-disable-next-line no-unreachable
  try {
    const base44 = createClientFromRequest(req);
    const { to, sender_name, library_name, new_books = [], shelf_url } = await req.json();

    if (!to || !sender_name || !shelf_url) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (new_books.length === 0) {
      return Response.json({ error: 'No new books to notify about' }, { status: 400 });
    }

    // Book cover grid (up to 6 books, 3 per row)
    const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
    const previewBooks = new_books.slice(0, 6).map((book) => {
      let imageUrl = book.cover_image;
      if (imageUrl && !imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
        imageUrl = imageUrl.startsWith('/') ? appUrl + imageUrl : appUrl + '/' + imageUrl;
      }
      if (imageUrl && imageUrl.includes('media.base44.com') && !imageUrl.startsWith('http')) {
        imageUrl = 'https://' + imageUrl;
      }
      return { title: book.title, author: book.author, cover: imageUrl, url: shelf_url };
    });
    const n = new_books.length;

    const subject = `📚 ${sender_name} added ${n} new book${n !== 1 ? 's' : ''} to their shelf!`;

    const body = renderEmail({
      preheader: `Their shelf just got bigger. See what ${sender_name} added.`,
      eyebrow: 'New books',
      heading: `${sender_name} just added ${n} new book${n !== 1 ? 's' : ''}`,
      bodyHtml:
        paragraph(`Their shelf just got bigger! Check out the latest additions to ${esc(sender_name)}'s library.${n > 6 ? ` And ${n - 6} more book${n - 6 !== 1 ? 's' : ''}...` : ''}`) +
        sectionTitle('New books added') +
        coverGrid(previewBooks),
      cta: { label: 'Browse their full library', url: shelf_url },
      afterCtaHtml:
        divider() +
        paragraph(`Don't have an account yet? <a href="${shelf_url}" style="color:#1F4D3A;font-weight:600;">Create your free account &amp; share your books →</a>`, { small: true, muted: true, margin: '0' }),
      footerNote: `You received this notification because you're connected with ${esc(sender_name)} on Shelf.<br><a href="${shelf_url}" style="color:#6B6257;text-decoration:underline;">Browse shelf</a> &nbsp;·&nbsp; <a href="${appUrl}" style="color:#6B6257;text-decoration:underline;">Unsubscribe</a>`,
    });

    await sendEmail({ to, subject, html: body });

    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});