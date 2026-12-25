// Generated from functions/sendWeeklyDigest.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink, shouldSkipEmail } from "../shared/emailUnsubscribe.js";
import { paragraph, sectionTitle, coverGrid, esc, escUrl } from "../shared/emailLayout.js";
import { emailKit, userLang } from "../shared/emailLanguage.js";
import { hasInbox } from "../shared/whatsappAlerts.js";
import { personName } from "../shared/groups.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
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
    url: book.shelf_url || `${appUrl}/dashboard?tab=browse`
  }));
}
function friendBlock(label, shelfUrl, books, t) {
  const preview = books.slice(0, 9);
  const more = books.length > 9 ? ` <span style="font-weight:400;color:#6B6257;">${t("(+{count} more)", { count: books.length - 9 })}</span>` : "";
  return `
    <div style="margin:0 0 20px;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;color:#1F1A14;margin:0 0 2px;">
        <a href="${escUrl(shelfUrl || appUrl + "/dashboard?tab=browse")}" style="color:#1F1A14;text-decoration:none;">${esc(label)}</a>${more}
      </div>
      ${coverGrid(gridItems(preview))}
    </div>`;
}
function stillOnShelf(e, liveIds, liveTitles) {
  if (e.event_type !== "new_book_added") return true;
  const p = e.payload || {};
  return p.book_id ? liveIds.has(p.book_id) : liveTitles.has(`${(p.sender_email || "").toLowerCase()}|${p.title}`);
}
function newBooksSection(events, t) {
  const newBookEvents = events.filter((e) => e.event_type === "new_book_added");
  if (newBookEvents.length === 0) return "";
  const bySender = {};
  for (const e of newBookEvents) {
    const p = e.payload || {};
    const key = personName(p.sender_name, p.sender_email, t) || t("A friend");
    if (!bySender[key]) bySender[key] = { shelf_url: p.shelf_url, books: [] };
    bySender[key].books.push(p);
  }
  let html = sectionTitle(t("New on your friends' shelves"));
  for (const [sender, { shelf_url, books }] of Object.entries(bySender)) {
    html += friendBlock(t("{sender}'s shelf", { sender }), shelf_url, books, t);
  }
  return html;
}
function readingSection(readingByFriend, t) {
  const friends = Object.entries(readingByFriend).filter(([, v]) => v.books.length > 0);
  if (friends.length === 0) return "";
  let html = sectionTitle(t("What your friends are reading"));
  for (const [friend, { shelf_url, books }] of friends) {
    html += friendBlock(t("{friend} is reading", { friend }), shelf_url, books, t);
  }
  return html;
}
function buildEmail({ recipientName, events, readingByFriend, kit }) {
  const { t, renderEmail, greeting } = kit;
  const newSection = newBooksSection(events, t);
  const readSection = readingSection(readingByFriend || {}, t);
  if (!newSection) return null;
  return renderEmail({
    appUrl,
    preheader: t("New books and current reads from your friends this week."),
    eyebrow: t("Weekly digest"),
    heading: t("Your week on Shelf"),
    bodyHtml: greeting(recipientName) + paragraph(t("Here's what's happening on your friends' shelves this week, all in one place."), { margin: "0" }) + newSection + readSection,
    cta: { label: t("Browse your friends' books"), url: `${appUrl}/dashboard?tab=browse` },
    footerNote: t("You're receiving this weekly digest because you have friends on Shelf.")
  });
}
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const pending = await api.asServiceRole.entities.NotificationQueue.filter({
      status: "pending",
      category: "digestible"
    });
    const bookIds = [...new Set(pending.map((e) => e.payload?.book_id).filter(Boolean))];
    const liveIds = /* @__PURE__ */ new Set();
    for (let i = 0; i < bookIds.length; i += 100) {
      const chunk = bookIds.slice(i, i + 100);
      for (const b of await api.asServiceRole.entities.Book.filter({ id: { $in: chunk } }, null, 5e3)) {
        if (b.status === "available") liveIds.add(b.id);
      }
    }
    const senders = [...new Set(pending.filter((e) => !e.payload?.book_id).map((e) => e.payload?.sender_email).filter(Boolean))];
    const liveTitles = /* @__PURE__ */ new Set();
    for (const owner of senders) {
      for (const b of await api.asServiceRole.entities.Book.filter({ owner_email: owner, status: "available" }, null, 5e3)) {
        liveTitles.add(`${owner.toLowerCase()}|${b.title}`);
      }
    }
    const stillThere = (e) => stillOnShelf(e, liveIds, liveTitles);
    const stale = pending.filter((e) => !stillThere(e));
    for (const e of stale) {
      await api.asServiceRole.entities.NotificationQueue.update(e.id, {
        status: "processed",
        processed_at: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    const byRecipient = {};
    for (const item of pending.filter(stillThere)) {
      if (!item.recipient_email) continue;
      const key = item.recipient_email.toLowerCase();
      if (!byRecipient[key]) byRecipient[key] = [];
      byRecipient[key].push(item);
    }
    const allUsers = await api.asServiceRole.entities.User.list();
    const nameByEmail = {};
    const langByEmail = {};
    for (const u of allUsers) {
      if (!u.email) continue;
      nameByEmail[u.email.toLowerCase()] = u.full_name?.split(" ")[0] || u.email.split("@")[0];
      langByEmail[u.email.toLowerCase()] = userLang(u);
    }
    const connections = await api.asServiceRole.entities.Connection.filter({ status: "accepted" });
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
    const personalBooks = (await api.asServiceRole.entities.Book.filter({ status: "personal" })).filter((b) => !b.only_me);
    const libraries = await api.asServiceRole.entities.Library.list();
    const libById = {};
    for (const l of libraries) libById[l.id] = l;
    const readingByOwner = {};
    for (const b of personalBooks) {
      const owner = (b.owner_email || "").toLowerCase();
      if (!owner) continue;
      const lib = libById[b.library_id];
      const shelfUrl = lib ? `${appUrl}/shelf/${lib.owner_username || owner.split("@")[0]}/${lib.slug}` : `${appUrl}/dashboard?tab=browse`;
      if (!readingByOwner[owner]) {
        readingByOwner[owner] = { name: nameByEmail[owner] || owner.split("@")[0], shelf_url: shelfUrl, books: [] };
      }
      readingByOwner[owner].books.push({ title: b.title, author: b.author, cover_image: b.cover_image, shelf_url: shelfUrl });
    }
    const recipientEmails = new Set(Object.keys(byRecipient));
    let emailsSent = 0;
    let eventsProcessed = 0;
    for (const email of recipientEmails) {
      const events = byRecipient[email] || [];
      if (!hasInbox(email) || await shouldSkipEmail(api, email, "marketing")) {
        for (const id of events.map((e) => e.id)) {
          await api.asServiceRole.entities.NotificationQueue.update(id, {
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
      const kit = emailKit(langByEmail[email]);
      const { t, subjectLine } = kit;
      const html = buildEmail({ recipientName: nameByEmail[email], events, readingByFriend, kit });
      const idsToMark = events.map((e) => e.id);
      try {
        if (html) {
          await sendEmail({
            to: email,
            subject: subjectLine(t("\u{1F4DA} Your weekly Shelf digest")),
            html
          });
          emailsSent++;
        }
        for (const id of idsToMark) {
          await api.asServiceRole.entities.NotificationQueue.update(id, {
            status: "processed",
            processed_at: (/* @__PURE__ */ new Date()).toISOString()
          });
          eventsProcessed++;
        }
      } catch (err) {
        console.error(`Failed digest for ${email}:`, err.message);
        for (const id of idsToMark) {
          await api.asServiceRole.entities.NotificationQueue.update(id, { status: "failed" });
        }
      }
    }
    return Response.json({ success: true, emailsSent, eventsProcessed, staleDropped: stale.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default,
  stillOnShelf
};
