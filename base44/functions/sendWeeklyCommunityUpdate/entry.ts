import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, greeting, paragraph, sectionTitle, coverGrid, esc, escUrl } from "../../shared/emailLayout.ts";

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

function sectionHtml({ heading, books, libraries }) {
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
  let html = sectionTitle(heading);
  for (const { lib, books: ownerBooks } of Object.values(byOwner)) {
    const username = lib.owner_username || lib.owner_email.split('@')[0];
    const shelfUrl = `${appUrl}/shelf/${username}`;
    const preview = ownerBooks.slice(0, 4);
    html += `
      <div style="margin:0 0 20px;">
        <div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;color:#1F1A14;margin:0 0 2px;">
          <a href="${escUrl(shelfUrl)}" style="color:#1F1A14;text-decoration:none;">${esc(lib.owner_name || lib.owner_email.split('@')[0])}'s shelf</a>
        </div>
        ${coverGrid(preview.map((book) => ({ title: book.title, author: book.author, cover: book.cover_image, url: shelfUrl })))}
      </div>`;
  }
  return html;
}

function buildEmail({ recipientName, newBooks, availableAgain, libraries, friendCount }) {
  const newSection = sectionHtml({ heading: "New on the shelf", books: newBooks, libraries });
  const availSection = sectionHtml({ heading: "Back & available", books: availableAgain, libraries });

  return renderEmail({
    appUrl,
    preheader: `New books and newly available ones from your friends this week.`,
    eyebrow: 'Weekly update',
    heading: 'Your week on Shelf',
    bodyHtml:
      greeting(recipientName) +
      paragraph(`Here's what's new across your ${friendCount} friend${friendCount !== 1 ? 's' : ''}'s ${friendCount !== 1 ? 'shelves' : 'shelf'} this week.`, { margin: '0' }) +
      newSection +
      availSection,
    cta: { label: "Browse your friends' books", url: `${appUrl}/dashboard` },
    footerNote: `You're receiving this because you have friends on Shelf. Weekly digest every Monday.`,
  });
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