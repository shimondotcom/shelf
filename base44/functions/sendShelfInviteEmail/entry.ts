import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <onboarding@resend.dev>";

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
  try {
    const base44 = createClientFromRequest(req);
    const { to, sender_name, library_name, book_previews = [], total_books, available_books, shelf_url } = await req.json();

    if (!to || !sender_name || !shelf_url) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Generate book preview HTML
    let bookPreviewHtml = '';
    if (book_previews.length > 0) {
      const previewBooks = book_previews.slice(0, 6);
      bookPreviewHtml = `
        <table width="100%" cellpadding="0" cellspacing="0" style="margin: 20px 0;">
          <tr>
            <td style="padding-bottom: 12px; font-size: 14px; color: #555;">
              <strong>A few books on their shelf:</strong>
            </td>
          </tr>
          ${previewBooks.map((book, idx) => `
          <tr style="${idx < previewBooks.length - 1 ? 'padding-bottom: 12px;' : ''}">
            <td style="padding: 8px 0; border-bottom: 1px solid #eee;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="50" style="vertical-align: top; padding-right: 12px;">
                    ${book.cover_image 
                      ? `<img src="${book.cover_image}" alt="${book.title}" style="width: 40px; height: 60px; object-fit: cover; border-radius: 4px; border: 1px solid #ddd;" />`
                      : `<div style="width: 40px; height: 60px; background: #f5f5f5; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 20px; border: 1px solid #ddd;">📖</div>`
                    }
                  </td>
                  <td style="vertical-align: middle;">
                    <div style="font-size: 14px; font-weight: 600; color: #333; margin-bottom: 2px;">${book.title}</div>
                    ${book.author ? `<div style="font-size: 12px; color: #666;">by ${book.author}</div>` : ''}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          `).join('')}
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
    <h1>📚 Shelf</h1>
    <p>Share books with friends</p>
  </div>

  <div class="invite-box">
    <h2>${sender_name} invited you to browse their library</h2>
    <p>
      ${sender_name} is sharing their personal library with you on Shelf. 
      Browse their collection and borrow books for free!
    </p>
    
    <div class="stats">
      <strong>${total_books}</strong> books total
      <span style="margin: 0 12px; color: #ddd;">|</span>
      <strong>${available_books}</strong> available now
    </div>
    
    ${bookPreviewHtml}
    
    <div style="text-align: center;">
      <a href="${shelf_url}" class="cta-button">Browse ${sender_name}'s Shelf →</a>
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
    <a href="${shelf_url}" style="color: #8B4513; text-decoration: none; font-weight: 600; font-size: 15px;">
      Get started — it takes just 2 minutes →
    </a>
  </div>

  <div class="footer">
    <p>You received this invitation because ${sender_name} added you as a friend on Shelf.</p>
    <p style="margin-top: 12px;">
      <a href="${shelf_url}" style="color: #8B4513; text-decoration: none;">Browse library</a> • 
      <a href="${Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app"}" style="color: #8B4513; text-decoration: none; margin-left: 8px;">Learn more about Shelf</a>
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