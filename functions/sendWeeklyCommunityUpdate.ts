import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, sectionTitle, coverGrid, esc, escUrl } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";
import { publicName } from "./shared/groups.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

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

function sectionHtml({ heading, books, libraries, t }) {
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
    const shelfUrl = lib.owner_username ? `${appUrl}/shelf/${lib.owner_username}` : `${appUrl}/dashboard?tab=browse`;
    const preview = ownerBooks.slice(0, 4);
    html += `
      <div style="margin:0 0 20px;">
        <div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;color:#1F1A14;margin:0 0 2px;">
          <a href="${escUrl(shelfUrl)}" style="color:#1F1A14;text-decoration:none;">${t("{sender}'s shelf", { sender: esc(publicName(lib.owner_name, t("A friend"))) })}</a>
        </div>
        ${coverGrid(preview.map((book) => ({ title: book.title, author: book.author, cover: book.cover_image, url: shelfUrl })))}
      </div>`;
  }
  return html;
}

function buildEmail({ recipientName, newBooks, availableAgain, libraries, friendCount, kit }) {
  const { t, tn, renderEmail, greeting } = kit;
  const newSection = sectionHtml({ heading: t("New on the shelf"), books: newBooks, libraries, t });
  const availSection = sectionHtml({ heading: t("Back & available"), books: availableAgain, libraries, t });

  return renderEmail({
    appUrl,
    preheader: t("New books and newly available ones from your friends this week."),
    eyebrow: t("Weekly update"),
    heading: t("Your week on Shelf"),
    bodyHtml:
      greeting(recipientName) +
      paragraph(tn(friendCount, "Here's what's new across your {count} friend's shelf this week.", "Here's what's new across your {count} friends' shelves this week."), { margin: '0' }) +
      newSection +
      availSection,
    cta: { label: t("Browse your friends' books"), url: `${appUrl}/dashboard?tab=browse` },
    footerNote: t("You're receiving this because you have friends on Shelf. Weekly digest every Monday."),
  });
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);

    // Emails every user, so only an admin (Admin > Communications) may run it.
    const caller = await api.auth.me().catch(() => null);
    if (caller?.role !== 'admin') {
      return Response.json({ error: 'Only an admin can send this' }, { status: 403 });
    }

    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const oneWeekAgoISO = oneWeekAgo.toISOString();

    // Load all data once (service role)
    const [allUsers, allConnections, allLibraries, allBooks] = await Promise.all([
      api.asServiceRole.entities.User.list(),
      api.asServiceRole.entities.Connection.list(),
      api.asServiceRole.entities.Library.list(),
      api.asServiceRole.entities.Book.list('-created_date', 500),
    ]);

    const acceptedConnections = allConnections.filter(c => c.status === 'accepted');

    let emailsSent = 0;
    let skipped = 0;

    for (const user of allUsers) {
      if (!hasInbox(user.email)) continue;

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
        b.status !== 'personal' && // reading it, or keeping it to themselves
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

      if (await shouldSkipEmail(api, user.email, "marketing")) { skipped++; continue; }

      const kit = emailKit(userLang(user));
      const html = buildEmail({
        kit,
        recipientName: user.full_name?.split(' ')[0] || user.email.split('@')[0],
        newBooks,
        availableAgain,
        libraries: friendLibraries,
        friendCount: friendEmails.length,
      });

      const totalCount = newBooks.length + availableAgain.length;
      const subject = kit.subjectLine(kit.tn(totalCount, "📚 {count} book update from your friends this week", "📚 {count} book updates from your friends this week"));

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