import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({ from: RESEND_FROM, to, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}

function bookCell(book, libraryOwnerUsername, librarySlug) {
  const shelfUrl = `${appUrl}/shelf/${libraryOwnerUsername}`;
  const img = book.cover_image
    ? `<img src="${book.cover_image}" alt="" style="width:90px;height:130px;object-fit:cover;border-radius:6px;border:1px solid #e0d8cf;box-shadow:0 2px 8px rgba(0,0,0,0.12);display:block;margin:0 auto;">`
    : `<div style="width:90px;height:130px;background:#f5f0eb;border-radius:6px;border:1px solid #e0d8cf;display:flex;align-items:center;justify-content:center;font-size:28px;margin:0 auto;">📖</div>`;
  return `
    <td style="padding:6px;vertical-align:top;text-align:center;width:110px;">
      <a href="${shelfUrl}" style="text-decoration:none;display:block;">
        ${img}
        <div style="font-size:11px;font-weight:600;color:#2c1810;margin-top:5px;line-height:1.3;max-width:100px;margin-left:auto;margin-right:auto;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${book.title}</div>
        ${book.author ? `<div style="font-size:10px;color:#888;margin-top:2px;max-width:100px;margin-left:auto;margin-right:auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">${book.author}</div>` : ''}
      </a>
    </td>`;
}

function sectionHtml({ heading, emoji, color, books, libraries }) {
  if (books.length === 0) return '';
  // Group by owner
  const byOwner = {};
  for (const book of books) {
    const lib = libraries.find(l => l.id === book.library_id);
    if (!lib) continue;
    const key = lib.owner_email;
    if (!byOwner[key]) byOwner[key] = { lib, books: [] };
    byOwner[key].books.push(book);
  }
  let html = `
    <div style="margin:28px 0 10px;">
      <div style="font-size:13px;font-weight:700;color:${color};text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;">${emoji} ${heading}</div>`;
  for (const { lib, books: ownerBooks } of Object.values(byOwner)) {
    const preview = ownerBooks.slice(0, 4);
    html += `
      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:600;color:#4a3728;margin-bottom:8px;">
          <a href="${appUrl}/shelf/${lib.owner_username || lib.owner_email.split('@')[0]}" style="color:#4a3728;text-decoration:none;">${lib.owner_name || lib.owner_email.split('@')[0]}'s shelf</a>
        </div>
        <table cellpadding="0" cellspacing="0"><tr>`;
    for (const book of preview) {
      html += bookCell(book, lib.owner_username || lib.owner_email.split('@')[0], lib.slug);
    }
    html += `</tr></table>
      </div>`;
  }
  html += `</div>`;
  return html;
}

function buildEmail({ recipientName, newBooks, availableAgain, libraries, friendCount }) {
  const newSection = sectionHtml({ heading: "New on the shelf", emoji: "✨", color: "#5a7a4a", books: newBooks, libraries });
  const availSection = sectionHtml({ heading: "Back & available", emoji: "🔓", color: "#8B4513", books: availableAgain, libraries });

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#333;background:#faf8f5;margin:0;padding:0;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

    <div style="background:linear-gradient(135deg,#6b3a2a 0%,#8B4513 100%);padding:32px 32px 24px;text-align:center;">
      <div style="font-size:36px;margin-bottom:6px;">📚</div>
      <h1 style="margin:0;color:#fff;font-family:Georgia,serif;font-size:26px;font-weight:400;">Your Weekly Shelf Update</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:14px;">What's happening in your reading community</p>
    </div>

    <div style="padding:28px 32px;">
      <p style="margin:0 0 4px;color:#4a3728;">Hi ${recipientName || 'there'},</p>
      <p style="margin:0 0 20px;color:#666;font-size:14px;">Here's what's new across your ${friendCount} friend${friendCount !== 1 ? 's' : ''}'s ${friendCount !== 1 ? 'shelves' : 'shelf'} this week.</p>

      ${newSection}
      ${availSection}

      <div style="text-align:center;margin:32px 0 8px;">
        <a href="${appUrl}/dashboard" style="display:inline-block;background:#8B4513;color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:600;font-size:15px;">Browse Your Friends' Books →</a>
      </div>
    </div>

    <div style="padding:20px 32px;border-top:1px solid #f0ebe4;text-align:center;background:#faf8f5;">
      <p style="margin:0;color:#aaa;font-size:11px;">You're receiving this because you have friends on <a href="${appUrl}" style="color:#8B4513;text-decoration:none;">Shelf</a>. Weekly digest every Monday.</p>
    </div>
  </div>
</body></html>`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const oneWeekAgoISO = oneWeekAgo.toISOString();

    // Load all data once (service role)
    const [allUsers, allConnections, allLibraries, allBooks] = await Promise.all([
      base44.asServiceRole.entities.User.list(),
      base44.asServiceRole.entities.Connection.list(),
      base44.asServiceRole.entities.Library.list(),
      base44.asServiceRole.entities.Book.list('-created_date', 500),
    ]);

    const acceptedConnections = allConnections.filter(c => c.status === 'accepted');

    let emailsSent = 0;
    let skipped = 0;

    for (const user of allUsers) {
      if (!user.email) continue;

      // Find this user's friends
      const friendEmails = acceptedConnections
        .filter(c => c.requester_email === user.email || c.recipient_email === user.email)
        .map(c => c.requester_email === user.email ? c.recipient_email : c.requester_email);

      if (friendEmails.length === 0) { skipped++; continue; }

      // Get all friend libraries
      const friendLibraries = allLibraries.filter(l => friendEmails.includes(l.owner_email));
      if (friendLibraries.length === 0) { skipped++; continue; }

      const friendLibraryIds = new Set(friendLibraries.map(l => l.id));

      // New books added this week by friends
      const newBooks = allBooks.filter(b =>
        friendLibraryIds.has(b.library_id) &&
        b.created_date >= oneWeekAgoISO
      );

      // Books that became available again this week (returned or unmarked from personal)
      const availableAgain = allBooks.filter(b =>
        friendLibraryIds.has(b.library_id) &&
        b.status === 'available' &&
        b.status_updated_at &&
        b.status_updated_at >= oneWeekAgoISO &&
        // Exclude books that are also in newBooks (they were just added as available)
        b.created_date < oneWeekAgoISO
      );

      if (newBooks.length === 0 && availableAgain.length === 0) { skipped++; continue; }

      if (await shouldSkipEmail(base44, user.email, "marketing")) { skipped++; continue; }

      const html = buildEmail({
        recipientName: user.full_name?.split(' ')[0] || user.email.split('@')[0],
        newBooks,
        availableAgain,
        libraries: friendLibraries,
        friendCount: friendEmails.length,
      });

      const totalCount = newBooks.length + availableAgain.length;
      const subject = `📚 ${totalCount} book${totalCount !== 1 ? 's' : ''} update${totalCount !== 1 ? 's' : ''} from your friends this week`;

      try {
        await sendEmail({ to: user.email, subject, html });
        emailsSent++;
      } catch (err) {
        console.error(`Failed to send to ${user.email}:`, err.message);
      }
    }

    return Response.json({ success: true, emailsSent, skipped });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});