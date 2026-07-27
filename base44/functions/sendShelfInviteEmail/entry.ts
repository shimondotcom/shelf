import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";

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

    // Generate book cover grid HTML (up to 6 books, 3 per row)
    let bookPreviewHtml = '';
    if (book_previews.length > 0) {
      const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
      const previewBooks = book_previews.slice(0, 6);
      // Split into rows of 3
      const rows = [];
      for (let i = 0; i < previewBooks.length; i += 3) {
        rows.push(previewBooks.slice(i, i + 3));
      }
      const bookCells = rows.map(row => {
        const cells = row.map(book => {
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
          // Fallback to placeholder if no valid image
          const hasValidImage = imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'));
          
          const imageHtml = hasValidImage
            ? '<img src="' + imageUrl + '" alt="' + book.title + '" style="width: 100%; max-width: 110px; height: 160px; object-fit: cover; border-radius: 8px; border: 1px solid #e0d8cf; box-shadow: 0 4px 12px rgba(0,0,0,0.15); display: block; margin: 0 auto;" />'
            : '<div style="width: 100%; max-width: 110px; height: 160px; background: #f5f0eb; border-radius: 8px; border: 1px solid #e0d8cf; display: table; margin: 0 auto;"><div style="display: table-cell; vertical-align: middle; text-align: center; font-size: 36px;">📖</div></div>';
          
          const titleHtml = '<div style="font-size: 11px; font-weight: 600; color: #2c1810; margin-top: 6px; line-height: 1.3; max-width: 110px; margin-left: auto; margin-right: auto; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">' + book.title + '</div>';
          const authorHtml = book.author ? '<div style="font-size: 10px; color: #888; margin-top: 2px; max-width: 110px; margin-left: auto; margin-right: auto; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;">' + book.author + '</div>' : '';
          
          return '<td width="33%" style="padding: 6px; vertical-align: top; text-align: center;">' +
            '<a href="' + ctaUrl + '" style="text-decoration: none; display: block;">' +
            imageHtml + titleHtml + authorHtml +
            '</a>' +
            '</td>';
        }).join('');
        
        const emptyCells = row.length < 3 ? Array(3 - row.length).fill('<td width="33%"></td>').join('') : '';
        return '<tr>' + cells + emptyCells + '</tr>';
      }).join('');

      bookPreviewHtml = `
        <div style="margin: 20px 0 8px; font-size: 13px; font-weight: 600; color: #6b4c3b; text-transform: uppercase; letter-spacing: 0.05em;">
          A few books on their shelf
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 20px;">
          ${bookCells}
        </table>
      `;
    }

    const subject = `${sender_name} invited you to browse their bookshelf on Shelf`;
    
    const body = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { text-align: center; padding: 30px 0; border-bottom: 2px solid #f0f0f0; margin-bottom: 30px; }
    .header h1 { font-size: 28px; color: #8B4513; margin: 0; font-family: Georgia, serif; }
    .header p { color: #666; margin: 8px 0 0; font-size: 14px; }
    .invite-box { background: linear-gradient(135deg, #f5f0eb 0%, #faf8f5 100%); border-radius: 12px; padding: 24px; margin: 24px 0; border: 1px solid #e8e0d5; }
    .invite-box h2 { font-size: 20px; margin: 0 0 12px; color: #2c1810; font-family: Georgia, serif; }
    .invite-box p { color: #555; font-size: 14px; margin: 0 0 16px; }
    .stats { display: inline-block; background: white; padding: 12px 20px; border-radius: 8px; margin: 16px 0; }
    .stats strong { color: #8B4513; font-size: 18px; }
    .stats span { color: #666; font-size: 13px; margin-left: 8px; }
    .cta-button { display: inline-block; background: #8B4513; color: white !important; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 20px 0; }
    .cta-button:hover { background: #6b3410; }
    .value-prop { background: #f9f9f9; border-radius: 8px; padding: 20px; margin: 24px 0; }
    .value-prop h3 { font-size: 16px; margin: 0 0 12px; color: #333; }
    .value-prop ul { margin: 0; padding-left: 20px; }
    .value-prop li { color: #555; font-size: 14px; margin-bottom: 8px; }
    .footer { text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; color: #888; font-size: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <img src="https://media.base44.com/images/public/69dce11f21a53c36c64f1f25/affd6d008_generated_image.png" alt="Shelf" width="56" height="56" style="border-radius: 12px; margin-bottom: 10px; display: block; margin-left: auto; margin-right: auto;" />
    <h1>Shelf</h1>
    <p>Share books with friends</p>
  </div>

  <div class="invite-box">
    <h2>${sender_name} invited you to browse their library</h2>
    <p>
      ${sender_name} is sharing their personal library with you on Shelf. 
      Create your free account to browse their collection and borrow books!
    </p>

    <div class="stats">
      <strong>${total_books}</strong> books total
      <span style="margin: 0 12px; color: #ddd;">|</span>
      <strong>${available_books}</strong> available now
    </div>

    ${bookPreviewHtml}

    <div style="text-align: center;">
      <a href="${ctaUrl}" class="cta-button">Create your account →</a>
    </div>
  </div>

  <div class="value-prop">
    <h3>🏡 Create your own shelf too!</h3>
    <ul>
      <li><strong>Share your books</strong> - Let friends borrow books you've already read</li>
      <li><strong>Discover new reads</strong> - Browse books from people you trust</li>
      <li><strong>Build your community</strong> - Connect with friends who love reading</li>
      <li><strong>It's free</strong> - No fees, just sharing books with friends</li>
    </ul>
  </div>

  <div style="text-align: center; margin: 30px 0;">
    <a href="${ctaUrl}" style="color: #8B4513; text-decoration: none; font-weight: 600; font-size: 15px;">
      Create your account & upload your books in 2 minutes →
    </a>
  </div>

  <div class="footer">
    <p>You received this invitation because ${sender_name} added you as a friend on Shelf.</p>
    <p style="margin-top: 12px;">
      <a href="${ctaUrl}" style="color: #8B4513; text-decoration: none;">Create account</a> • 
      <a href="${Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app"}" style="color: #8B4513; text-decoration: none; margin-left: 8px;">Learn more</a>
    </p>
  </div>
</body>
</html>
    `;

    await sendEmail({ to, subject, html: body });

    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});