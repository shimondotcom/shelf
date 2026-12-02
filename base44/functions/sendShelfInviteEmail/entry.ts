import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, paragraph, sectionTitle, subheading, coverGrid, divider, list, link, esc, escUrl } from "../../shared/emailLayout.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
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
  try {
    const base44 = createClientFromRequest(req);
    const { to, sender_name, library_name, book_previews = [], total_books, available_books, shelf_url, invite_url } = await req.json();

    if (!to || !sender_name) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (await shouldSkipEmail(base44, to, "marketing")) {
      return Response.json({ success: true, skipped: 'unsubscribed' });
    }

    // The button should send invitees into account creation + onboarding, not the
    // public shelf. Fall back to a /welcome route on the app if no invite_url given.
    const appUrlBase = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
    const ctaUrl = invite_url || `${appUrlBase}/welcome?invite=1`;

    // Book cover grid (up to 6 books, 3 per row)
    let bookPreviewHtml = '';
    if (book_previews.length > 0) {
      const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
      const previewBooks = book_previews.slice(0, 6).map((book) => {
        // Ensure cover_image is an absolute URL for email clients
        let imageUrl = book.cover_image;
        if (imageUrl && !imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
          // If it's a relative path or CDN URL, make it absolute
          imageUrl = imageUrl.startsWith('/') ? appUrl + imageUrl : appUrl + '/' + imageUrl;
        }
        // Also handle Base44 media URLs (media.base44.com)
        if (imageUrl && imageUrl.includes('media.base44.com') && !imageUrl.startsWith('http')) {
          imageUrl = 'https://' + imageUrl;
        }
        return { title: book.title, author: book.author, cover: imageUrl, url: ctaUrl };
      });
      bookPreviewHtml = sectionTitle('A few books on their shelf') + coverGrid(previewBooks);
    }

    const subject = `${sender_name} invited you to browse their bookshelf on Shelf`;
    const appHome = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

    const statCell = (value, label) => `
      <td width="50%" align="center" bgcolor="#E6EFE8" style="width:50%;background:#E6EFE8;border-radius:12px;padding:14px 8px;text-align:center;">
        <div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.1;font-weight:700;color:#1F4D3A;">${esc(value ?? 0)}</div>
        <div style="margin-top:4px;font-size:13px;color:#6B6257;">${label}</div>
      </td>`;
    const statsHtml = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 8px;border-collapse:separate;border-spacing:0;">
        <tr>${statCell(total_books, 'books total')}<td width="12" style="width:12px;">&nbsp;</td>${statCell(available_books, 'available now')}</tr>
      </table>`;

    const body = renderEmail({
      preheader: `${sender_name} is sharing their personal library with you. Create an account to browse and borrow.`,
      eyebrow: 'You’re invited',
      heading: `${sender_name} invited you to browse their library`,
      bodyHtml:
        paragraph(`${esc(sender_name)} is sharing their personal library with you on Shelf. Create your account to browse their collection and borrow books!`) +
        statsHtml +
        bookPreviewHtml,
      cta: { label: 'Create your account', url: ctaUrl },
      afterCtaHtml:
        divider() +
        subheading('Create your own shelf too') +
        list([
          `<strong>Share your books.</strong> Let friends borrow books you've already read.`,
          `<strong>Discover new reads.</strong> Browse books from people you trust.`,
          `<strong>Build your community.</strong> Connect with friends who love reading.`,
          `<strong>Keep it private.</strong> Only people you connect with see your books.`,
        ]) +
        paragraph(link('Create your account & upload your books in 2 minutes →', ctaUrl), { margin: '0' }),
      footerNote: `You received this invitation because ${esc(sender_name)} added you as a friend on Shelf.<br><a href="${escUrl(ctaUrl)}" style="color:#6B6257;text-decoration:underline;">Create account</a> &nbsp;·&nbsp; <a href="${escUrl(appHome)}" style="color:#6B6257;text-decoration:underline;">Learn more</a>`,
    });

    await sendEmail({ to, subject, html: body });

    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});