import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelfshare.org>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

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
    
    // Verify admin access (scheduled task)
    const user = await base44.auth.me();
    if (!user || user.role !== "admin") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get all libraries
    const allLibraries = await base44.asServiceRole.entities.Library.list();
    
    let notificationsSent = 0;
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    for (const library of allLibraries) {
      // Get books added in the last week
      const allBooks = await base44.asServiceRole.entities.Book.filter({ 
        library_id: library.id 
      });
      
      const newBooks = allBooks.filter(book => {
        const createdDate = new Date(book.created_date);
        return createdDate >= oneWeekAgo && book.status === "available";
      });

      // Books the owner is currently reading (marked "personal").
      const readingBooks = allBooks.filter(book => book.status === "personal");

      // Send a weekly update even with no new books, as long as there's
      // something to share (new arrivals or currently-reading books).
      if (newBooks.length === 0 && readingBooks.length === 0) continue;

      // Get accepted connections (friends) for this library owner
      const allConnections = await base44.asServiceRole.entities.Connection.filter({});
      const friendConnections = allConnections.filter(c => 
        c.status === "accepted" && 
        (c.requester_email.toLowerCase() === library.owner_email.toLowerCase() || 
         c.recipient_email.toLowerCase() === library.owner_email.toLowerCase())
      );

      if (friendConnections.length === 0) continue;

      // Get friend emails
      const friendEmails = friendConnections.map(c => 
        c.requester_email.toLowerCase() === library.owner_email.toLowerCase()
          ? c.recipient_email
          : c.requester_email
      );

      // Render a grid of up to 6 book covers under a section heading.
      const renderBookGrid = (books, heading) => {
        const cells = books.slice(0, 6).map(book => {
          let imageUrl = book.cover_image || "";
          if (imageUrl && !imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
            imageUrl = imageUrl.startsWith('/') ? appUrl + imageUrl : appUrl + '/' + imageUrl;
          }
          if (imageUrl && imageUrl.includes('media.base44.com') && !imageUrl.startsWith('http')) {
            imageUrl = 'https://' + imageUrl;
          }

          const hasValidImage = imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'));

          const imageHtml = hasValidImage
            ? `<img src="${imageUrl}" alt="${book.title}" style="width: 100%; max-width: 110px; height: 160px; object-fit: cover; border-radius: 8px; border: 1px solid #e0d8cf; box-shadow: 0 4px 12px rgba(0,0,0,0.15); display: block; margin: 0 auto;" />`
            : `<div style="width: 100%; max-width: 110px; height: 160px; background: #f5f0eb; border-radius: 8px; border: 1px solid #e0d8cf; display: table; margin: 0 auto;"><div style="display: table-cell; vertical-align: middle; text-align: center; font-size: 36px;">📖</div></div>`;

          const titleHtml = `<div style="font-size: 11px; font-weight: 600; color: #2c1810; margin-top: 6px; line-height: 1.3; max-width: 110px; margin-left: auto; margin-right: auto; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">${book.title}</div>`;
          const authorHtml = book.author ? `<div style="font-size: 10px; color: #888; margin-top: 2px; max-width: 110px; margin-left: auto; margin-right: auto; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;">${book.author}</div>` : '';

          return `<td width="33%" style="padding: 6px; vertical-align: top; text-align: center;">
            <a href="${appUrl}/library/${library.id}" style="text-decoration: none; display: block;">
              ${imageHtml}${titleHtml}${authorHtml}
            </a>
          </td>`;
        }).join('');

        return `
        <div style="margin: 20px 0 8px; font-size: 13px; font-weight: 600; color: #6b4c3b; text-transform: uppercase; letter-spacing: 0.05em;">
          ${heading}
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 20px;">
          <tr>${cells}</tr>
        </table>
        `;
      };

      const newBooksHtml = newBooks.length > 0 ? renderBookGrid(newBooks, "New this week") : '';
      const readingHtml = readingBooks.length > 0 ? renderBookGrid(readingBooks, `📖 ${library.owner_name} is currently reading`) : '';
      const bookPreviewHtml = newBooksHtml + readingHtml;

      const shelfUrl = `${appUrl}/shelf/${library.owner_username || library.owner_email.split('@')[0]}/${library.slug}`;
      const signupUrl = `${appUrl}/welcome?invite=1`;

      const subject = newBooks.length > 0
        ? `📚 ${library.owner_name} added ${newBooks.length} new book${newBooks.length !== 1 ? 's' : ''} to their shelf!`
        : `📖 What ${library.owner_name} is reading this week`;

      const buildBody = (isRegistered) => {
      const signupBlock = isRegistered ? '' : `
  <div style="background: linear-gradient(135deg, #f5f0eb 0%, #faf8f5 100%); border: 1px solid #e8e0d5; border-radius: 12px; padding: 24px; margin: 24px 0; text-align: center;">
    <h2 style="font-size: 20px; margin: 0 0 12px; color: #2c1810; font-family: Georgia, serif;">📚 Join ${library.owner_name} on Shelf — it's free</h2>
    <p style="color: #555; font-size: 14px; margin: 0 0 18px;">Create a free account to borrow books from friends, get notified about new arrivals, and share your own library.</p>
    <a href="${signupUrl}" style="display: inline-block; background: #8B4513; color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 15px;">Create your free account →</a>
  </div>`;
      return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { text-align: center; padding: 30px 0; border-bottom: 2px solid #f0f0f0; margin-bottom: 30px; }
    .header h1 { font-size: 28px; color: #8B4513; margin: 0; font-family: Georgia, serif; }
    .new-badge { display: inline-block; background: #10b981; color: white; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; margin-bottom: 12px; }
    .invite-box { background: linear-gradient(135deg, #f5f0eb 0%, #faf8f5 100%); border-radius: 12px; padding: 24px; margin: 24px 0; border: 1px solid #e8e0d5; }
    .invite-box h2 { font-size: 20px; margin: 0 0 12px; color: #2c1810; font-family: Georgia, serif; }
    .cta-button { display: inline-block; background: #8B4513; color: white !important; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 20px 0; }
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
    <span class="new-badge">${newBooks.length > 0 ? '✨ New This Week' : '📖 This Week on Shelf'}</span>
    <h2>${newBooks.length > 0
      ? `${library.owner_name} added ${newBooks.length} new book${newBooks.length !== 1 ? 's' : ''}`
      : `${library.owner_name}'s week in books`}</h2>
    <p>${newBooks.length > 0 ? 'Their shelf just got bigger! Check out the latest additions.' : 'Here\'s what they\'re reading right now.'}</p>

    ${bookPreviewHtml}

    <div style="text-align: center;">
      <a href="${shelfUrl}" class="cta-button">Browse Their Library →</a>
    </div>
  </div>

  ${signupBlock}

  <div class="footer">
    <p>You received this notification because you're connected with ${library.owner_name} on Shelf.</p>
  </div>
</body>
</html>
      `;
      };

      // Send to all friends — unregistered recipients get a signup CTA.
      for (const friendEmail of friendEmails) {
        try {
          const existing = await base44.asServiceRole.entities.User.filter({ email: friendEmail.toLowerCase() }).catch(() => []);
          const isRegistered = (existing || []).length > 0;
          await sendEmail({ to: friendEmail, subject, html: buildBody(isRegistered) });
          notificationsSent++;
        } catch (err) {
          console.error(`Failed to send to ${friendEmail}:`, err);
        }
      }
    }

    return Response.json({ success: true, notificationsSent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});