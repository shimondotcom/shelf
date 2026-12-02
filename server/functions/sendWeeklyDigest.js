// Ported from base44/functions/sendWeeklyDigest/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { appendUnsubscribeLink, shouldSkipEmail } from "../shared/emailUnsubscribe.js";
import { renderEmail, greeting, paragraph, sectionTitle, coverGrid, esc, escUrl } from "../shared/emailLayout.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";
async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`
    },
    body: JSON.stringify({ from: RESEND_FROM, to, subject, html })
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}
function gridItems(books) {
  return books.map((book) => ({
    title: book.title,
    author: book.author,
    cover: book.cover_image,
    url: book.shelf_url || `${appUrl}/dashboard`
  }));
}
function friendBlock(label, shelfUrl, books) {
  const preview = books.slice(0, 9);
  const more = books.length > 9 ? ` <span style="font-weight:400;color:#6B6257;">(+${books.length - 9} more)</span>` : "";
  return `
    <div style="margin:0 0 20px;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;color:#1F1A14;margin:0 0 2px;">
        <a href="${escUrl(shelfUrl || appUrl + "/dashboard")}" style="color:#1F1A14;text-decoration:none;">${esc(label)}</a>${more}
      </div>
      ${coverGrid(gridItems(preview))}
    </div>`;
}
function newBooksSection(events) {
  const newBookEvents = events.filter((e) => e.event_type === "new_book_added");
  if (newBookEvents.length === 0) return "";
  const bySender = {};
  for (const e of newBookEvents) {
    const p = e.payload || {};
    const key = p.sender_name || p.sender_email || "A friend";
    if (!bySender[key]) bySender[key] = { shelf_url: p.shelf_url, books: [] };
    bySender[key].books.push(p);
  }
  let html = sectionTitle("New on your friends' shelves");
  for (const [sender, { shelf_url, books }] of Object.entries(bySender)) {
    html += friendBlock(`${sender}'s shelf`, shelf_url, books);
  }
  return html;
}
function readingSection(readingByFriend) {
  const friends = Object.entries(readingByFriend).filter(([, v]) => v.books.length > 0);
  if (friends.length === 0) return "";
  let html = sectionTitle("What your friends are reading");
  for (const [friend, { shelf_url, books }] of friends) {
    html += friendBlock(`${friend} is reading`, shelf_url, books);
  }
  return html;
}
function buildEmail({ recipientName, events, readingByFriend }) {
  const newSection = newBooksSection(events);
  const readSection = readingSection(readingByFriend || {});
  if (!newSection && !readSection) return null;
  return renderEmail({
    appUrl,
    preheader: `New books and current reads from your friends this week.`,
    eyebrow: "Weekly digest",
    heading: "Your week on Shelf",
    bodyHtml: greeting(recipientName) + paragraph(`Here's what's happening on your friends' shelves this week, all in one place.`, { margin: "0" }) + newSection + readSection,
    cta: { label: "Browse your friends' books", url: `${appUrl}/dashboard` },
    footerNote: `You're receiving this weekly digest because you have friends on Shelf.`
  });
}
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const pending = await base44.asServiceRole.entities.NotificationQueue.filter({
      status: "pending",
      category: "digestible"
    });
    const byRecipient = {};
    for (const item of pending) {
      if (!item.recipient_email) continue;
      const key = item.recipient_email.toLowerCase();
      if (!byRecipient[key]) byRecipient[key] = [];
      byRecipient[key].push(item);
    }
    const allUsers = await base44.asServiceRole.entities.User.list();
    const nameByEmail = {};
    for (const u of allUsers) {
      if (u.email) nameByEmail[u.email.toLowerCase()] = u.full_name?.split(" ")[0] || u.email.split("@")[0];
    }
    const connections = await base44.asServiceRole.entities.Connection.filter({ status: "accepted" });
    const friendsOf = {};
    const addFriend = (a, b) => {
      if (!a || !b) return;
      const k = a.toLowerCase();
      if (!friendsOf[k]) friendsOf[k] = /* @__PURE__ */ new Set();
      friendsOf[k].add(b.toLowerCase());
    };
    for (const c of connections) {
      addFriend(c.requester_email, c.recipient_email);
      addFriend(c.recipient_email, c.requester_email);
    }
    const personalBooks = await base44.asServiceRole.entities.Book.filter({ status: "personal" });
    const libraries = await base44.asServiceRole.entities.Library.list();
    const libById = {};
    for (const l of libraries) libById[l.id] = l;
    const readingByOwner = {};
    for (const b of personalBooks) {
      const owner = (b.owner_email || "").toLowerCase();
      if (!owner) continue;
      const lib = libById[b.library_id];
      const shelfUrl = lib ? `${appUrl}/shelf/${lib.owner_username || owner.split("@")[0]}/${lib.slug}` : `${appUrl}/dashboard`;
      if (!readingByOwner[owner]) {
        readingByOwner[owner] = { name: nameByEmail[owner] || owner.split("@")[0], shelf_url: shelfUrl, books: [] };
      }
      readingByOwner[owner].books.push({ title: b.title, author: b.author, cover_image: b.cover_image, shelf_url: shelfUrl });
    }
    const recipientEmails = /* @__PURE__ */ new Set([
      ...Object.keys(byRecipient),
      ...Object.keys(friendsOf)
    ]);
    let emailsSent = 0;
    let eventsProcessed = 0;
    for (const email of recipientEmails) {
      const events = byRecipient[email] || [];
      if (await shouldSkipEmail(base44, email, "marketing")) {
        for (const id of events.map((e) => e.id)) {
          await base44.asServiceRole.entities.NotificationQueue.update(id, {
            status: "processed",
            processed_at: (/* @__PURE__ */ new Date()).toISOString()
          });
        }
        continue;
      }
      const readingByFriend = {};
      for (const friendEmail of friendsOf[email] || []) {
        const r = readingByOwner[friendEmail];
        if (r && r.books.length > 0) {
          readingByFriend[r.name] = { shelf_url: r.shelf_url, books: r.books };
        }
      }
      const html = buildEmail({ recipientName: nameByEmail[email], events, readingByFriend });
      const idsToMark = events.map((e) => e.id);
      try {
        if (html) {
          await sendEmail({
            to: email,
            subject: `\u{1F4DA} Your weekly Shelf digest`,
            html
          });
          emailsSent++;
        }
        for (const id of idsToMark) {
          await base44.asServiceRole.entities.NotificationQueue.update(id, {
            status: "processed",
            processed_at: (/* @__PURE__ */ new Date()).toISOString()
          });
          eventsProcessed++;
        }
      } catch (err) {
        console.error(`Failed digest for ${email}:`, err.message);
        for (const id of idsToMark) {
          await base44.asServiceRole.entities.NotificationQueue.update(id, { status: "failed" });
        }
      }
    }
    return Response.json({ success: true, emailsSent, eventsProcessed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
