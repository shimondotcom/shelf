import { createClientFromRequest } from '../server/client.js';
import { readerOf } from "./shared/household.ts";
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, sectionTitle, coverGrid, esc, escUrl } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { alertContact, hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { publicName } from "./shared/groups.ts";
import { markTold, loadNews, newBooksOn, pendingNews, rememberMissed, wantsNews } from "./shared/newBooks.ts";
import { newBooksList, newBooksText } from '../server/agent/newBooks.js';
import { reminderRun } from "./shared/shabbat.ts";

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

// Turns a list of digest books into cover-grid items linking to their shelf.
function gridItems(books) {
  return books.map((book) => ({
    title: book.title,
    author: book.author,
    cover: book.cover_image,
    url: book.shelf_url || `${appUrl}/dashboard?tab=browse`,
  }));
}

// A friend's row: linked "<name>'s shelf" label + up to 9 covers.
function friendBlock(label, shelfUrl, books, t) {
  const preview = books.slice(0, 9);
  const more = books.length > 9 ? ` <span style="font-weight:400;color:#6B6257;">${t("(+{count} more)", { count: books.length - 9 })}</span>` : '';
  return `
    <div style="margin:0 0 20px;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;color:#1F1A14;margin:0 0 2px;">
        <a href="${escUrl(shelfUrl || appUrl + '/dashboard?tab=browse')}" style="color:#1F1A14;text-decoration:none;">${esc(label)}</a>${more}
      </div>
      ${coverGrid(gridItems(preview))}
    </div>`;
}

// Splits this week's new books into friends' books, by the friend who added them, and the
// rest, by the group they're in. books: from loadNews; events: where the covers' links are.
function newBooksSection(books, events, t) {
  const payloadOf = new Map(events.map((e) => [e.payload.book_id, e.payload]));
  const friends = {};
  const groups = {};
  for (const b of books) {
    const p = payloadOf.get(b.book_id);
    const item = { title: b.title, author: b.author, cover_image: b.cover };
    if (b.source === 'group') {
      const url = `${appUrl}/groups/${b.group_id}`;
      (groups[b.group_id] ||= { label: b.group_name, url, books: [] }).books.push({ ...item, shelf_url: `${appUrl}/book/${b.book_id}` });
    } else {
      const key = publicName(p.sender_name, t("A friend"));
      (friends[key] ||= { label: t("{sender}'s shelf", { sender: key }), url: p.shelf_url, books: [] }).books.push({ ...item, shelf_url: p.shelf_url });
    }
  }
  const section = (title, blocks) => blocks.length
    ? sectionTitle(title) + blocks.map((b) => friendBlock(b.label, b.url, b.books, t)).join('')
    : '';
  return section(t("New on your friends' shelves"), Object.values(friends)) + section(t("New in your groups"), Object.values(groups));
}

// Groups friends' currently-reading books by the friend reading them.
function readingSection(readingByFriend, t) {
  const friends = Object.entries(readingByFriend).filter(([, v]) => v.books.length > 0);
  if (friends.length === 0) return '';

  let html = sectionTitle(t("What your friends are reading"));
  for (const [friend, { shelf_url, books }] of friends) {
    html += friendBlock(t("{friend} is reading", { friend }), shelf_url, books, t);
  }
  return html;
}

export function buildEmail({ recipientName, books, events, readingByFriend, kit }) {
  const { t, renderEmail, greeting } = kit;
  const inGroups = books.some((b) => b.source === 'group');

  return renderEmail({
    appUrl,
    preheader: inGroups ? t("New books from your friends and groups this week.") : t("New books and current reads from your friends this week."),
    eyebrow: t("Weekly digest"),
    heading: t("Your week on Shelf"),
    bodyHtml:
      greeting(recipientName) +
      paragraph(inGroups
        ? t("Here's what's new from your friends and groups this week, all in one place.")
        : t("Here's what's happening on your friends' shelves this week, all in one place."), { margin: '0' }) +
      newBooksSection(books, events, t) +
      readingSection(readingByFriend || {}, t),
    cta: { label: inGroups ? t("See what you can borrow") : t("Browse your friends' books"), url: `${appUrl}/dashboard?tab=browse` },
    footerNote: inGroups
      ? t("You're receiving this weekly digest because you have friends or groups on Shelf.")
      : t("You're receiving this weekly digest because you have friends on Shelf."),
  });
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'sendWeeklyDigest');

    const { entities } = api.asServiceRole;
    const today = new Date().toISOString().slice(0, 10);

    // Group queued events by recipient.
    const byRecipient = {};
    const pending = await pendingNews(entities);
    const booksFor = await loadNews(entities, pending);
    for (const item of pending) {
      if (!item.recipient_email) continue;
      const key = item.recipient_email.toLowerCase();
      if (!byRecipient[key]) byRecipient[key] = [];
      byRecipient[key].push(item);
    }

    // Resolve recipient display names.
    const allUsers = await api.asServiceRole.entities.User.list();
    const nameByEmail = {};
    const langByEmail = {};
    const userByEmail = {};
    for (const u of allUsers) {
      if (!u.email) continue;
      nameByEmail[u.email.toLowerCase()] = publicName(u.full_name, '').split(' ')[0];
      langByEmail[u.email.toLowerCase()] = userLang(u);
      userByEmail[u.email.toLowerCase()] = u;
    }

    // Build each user's accepted-friend set from the connection graph.
    const connections = await api.asServiceRole.entities.Connection.filter({ status: 'accepted' });
    const friendsOf = {}; // email(lower) -> Set of friend emails(lower)
    const addFriend = (a, b) => {
      if (!a || !b) return;
      const k = a.toLowerCase();
      if (!friendsOf[k]) friendsOf[k] = new Set();
      friendsOf[k].add(b.toLowerCase());
    };
    for (const c of connections) {
      addFriend(c.requester_email, c.recipient_email);
      addFriend(c.recipient_email, c.requester_email);
    }

    // Gather currently-reading ("personal") books, grouped by owner.
    const personalBooks = (await api.asServiceRole.entities.Book.filter({ status: 'personal' }))
      .filter((b) => !b.only_me); // books their owner keeps to themselves
    const libraries = await api.asServiceRole.entities.Library.list();
    const libById = {};
    for (const l of libraries) libById[l.id] = l;

    const readingByOwner = {}; // owner email(lower) -> { name, shelf_url, books[] }
    for (const b of personalBooks) {
      const owner = readerOf(b); // on a shared shelf it can be the other one
      if (!owner) continue;
      const lib = libById[b.library_id];
      const shelfUrl = lib?.owner_username
        ? `${appUrl}/shelf/${lib.owner_username}/${lib.slug}`
        : `${appUrl}/dashboard?tab=browse`;
      if (!readingByOwner[owner]) {
        readingByOwner[owner] = { name: nameByEmail[owner] || '', shelf_url: shelfUrl, books: [] };
      }
      readingByOwner[owner].books.push({ title: b.title, author: b.author, cover_image: b.cover_image, shelf_url: shelfUrl });
    }

    let emailsSent = 0;
    let messagesSent = 0;
    let eventsProcessed = 0;

    // Only people with new books they can borrow hear anything. "Currently reading" rides
    // along in the email but isn't news on its own.
    for (const [email, events] of Object.entries(byRecipient)) {
      if (await run.skip(email)) continue;
      const user = userByEmail[email];
      const books = await wantsNews(api, email, user) ? booksFor(email) : [];

      // One message, on one channel: WhatsApp for those who get alerts there, email for the
      // rest and for anyone the WhatsApp message didn't reach.
      const texted = books.length > 0 && newBooksOn() && user && await sendAlert(api, email, 'new_books', (lang) => [newBooksList(books, lang)], {
        key: `new_books:${user.id}:${today}`,
        recentText: (lang) => newBooksText(books, lang),
      });
      if (texted === true) messagesSent++;

      // Neither way works: Dewey mentions them when they next write to him.
      if (books.length && newBooksOn() && user && !texted && !hasInbox(email) && await alertContact(api, email)) await rememberMissed(entities, user, books);

      if (!books.length || texted || !hasInbox(email)) {
        await markTold(entities, events);
        eventsProcessed += events.length;
        continue;
      }

      // Collect this recipient's friends' currently-reading books.
      const readingByFriend = {};
      for (const friendEmail of (friendsOf[email] || [])) {
        const r = readingByOwner[friendEmail];
        if (r && r.books.length > 0) {
          readingByFriend[r.name || emailKit(langByEmail[email]).t("A friend")] = { shelf_url: r.shelf_url, books: r.books };
        }
      }

      const kit = emailKit(langByEmail[email]);
      const { t, subjectLine } = kit;
      try {
        await sendEmail({
          to: email,
          subject: subjectLine(t("📚 Your weekly Shelf digest")),
          html: buildEmail({ recipientName: nameByEmail[email], books, events, readingByFriend, kit }),
        });
        emailsSent++;
        await markTold(entities, events);
        eventsProcessed += events.length;
      } catch (err) {
        console.error(`Failed digest for ${email}:`, err.message);
        for (const { id } of events) {
          await entities.NotificationQueue.update(id, { status: 'failed' });
        }
      }
    }

    return Response.json({ success: true, emailsSent, messagesSent, eventsProcessed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});