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

function bookCell(book) {
  const url = book.shelf_url || `${appUrl}/dashboard`;
  const img = book.cover_image
    ? `<img src="${book.cover_image}" alt="" style="width:100px;height:148px;object-fit:cover;border-radius:8px;border:1px solid #e0d8cf;box-shadow:0 3px 10px rgba(0,0,0,0.14);display:block;margin:0 auto;">`
    : `<div style="width:100px;height:148px;background:#f5f0eb;border-radius:8px;border:1px solid #e0d8cf;display:table;margin:0 auto;"><div style="display:table-cell;vertical-align:middle;text-align:center;font-size:32px;">📖</div></div>`;
  // 3 columns per row → ~33% width each, generous vertical padding so covers breathe.
  return `
    <td width="33.33%" style="padding:14px 8px;vertical-align:top;text-align:center;">
      <a href="${url}" style="text-decoration:none;display:block;">
        ${img}
        <div style="font-size:11px;font-weight:600;color:#2c1810;margin-top:8px;line-height:1.35;max-width:120px;margin-left:auto;margin-right:auto;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${book.title}</div>
        ${book.author ? `<div style="font-size:10px;color:#888;margin-top:3px;max-width:120px;margin-left:auto;margin-right:auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">${book.author}</div>` : ''}
      </a>
    </td>`;
}

// Lays book cells out in rows of 3, padding the final row so columns stay aligned.
function bookGrid(books) {
  const rows = [];
  for (let i = 0; i < books.length; i += 3) {
    const row = books.slice(i, i + 3);
    const cells = row.map(bookCell).join('');
    const fillers = row.length < 3 ? Array(3 - row.length).fill('<td width="33.33%"></td>').join('') : '';
    rows.push(`<tr>${cells}${fillers}</tr>`);
  }
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:4px;">${rows.join('')}</table>`;
}

// Groups this recipient's "new_book_added" events by the friend who added them.
function newBooksSection(events) {
  const newBookEvents = events.filter(e => e.event_type === 'new_book_added');
  if (newBookEvents.length === 0) return '';

  const bySender = {};
  for (const e of newBookEvents) {
    const p = e.payload || {};
    const key = p.sender_name || p.sender_email || 'A friend';
    if (!bySender[key]) bySender[key] = { shelf_url: p.shelf_url, books: [] };
    bySender[key].books.push(p);
  }

  let html = `
    <div style="margin:28px 0 10px;">
      <div style="font-size:13px;font-weight:700;color:#5a7a4a;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;">✨ New on your friends' shelves</div>`;
  for (const [sender, { shelf_url, books }] of Object.entries(bySender)) {
    const preview = books.slice(0, 9);
    html += `
      <div style="margin-bottom:24px;">
        <div style="font-size:13px;font-weight:600;color:#4a3728;margin-bottom:4px;">
          <a href="${shelf_url || appUrl + '/dashboard'}" style="color:#4a3728;text-decoration:none;">${sender}'s shelf${books.length > 9 ? ` (+${books.length - 9} more)` : ''}</a>
        </div>
        ${bookGrid(preview)}
      </div>`;
  }
  html += `</div>`;
  return html;
}

// Groups friends' currently-reading books by the friend reading them.
function readingSection(readingByFriend) {
  const friends = Object.entries(readingByFriend).filter(([, v]) => v.books.length > 0);
  if (friends.length === 0) return '';

  let html = `
    <div style="margin:28px 0 10px;">
      <div style="font-size:13px;font-weight:700;color:#8B4513;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;">📖 What your friends are reading</div>`;
  for (const [friend, { shelf_url, books }] of friends) {
    const preview = books.slice(0, 9);
    html += `
      <div style="margin-bottom:24px;">
        <div style="font-size:13px;font-weight:600;color:#4a3728;margin-bottom:4px;">
          <a href="${shelf_url || appUrl + '/dashboard'}" style="color:#4a3728;text-decoration:none;">${friend} is reading${books.length > 9 ? ` (+${books.length - 9} more)` : ''}</a>
        </div>
        ${bookGrid(preview)}
      </div>`;
  }
  html += `</div>`;
  return html;
}

function buildEmail({ recipientName, events, readingByFriend }) {
  const newSection = newBooksSection(events);
  const readSection = readingSection(readingByFriend || {});
  // Skip only if there's genuinely nothing to show this week.
  if (!newSection && !readSection) return null;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#333;background:#faf8f5;margin:0;padding:0;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:linear-gradient(135deg,#6b3a2a 0%,#8B4513 100%);padding:32px 32px 24px;text-align:center;">
      <div style="font-size:36px;margin-bottom:6px;">📚</div>
      <h1 style="margin:0;color:#fff;font-family:Georgia,serif;font-size:26px;font-weight:400;">Your Weekly Shelf Digest</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:14px;">What's new in your reading community</p>
    </div>
    <div style="padding:28px 32px;">
      <p style="margin:0 0 4px;color:#4a3728;">Hi ${recipientName || 'there'},</p>
      <p style="margin:0 0 20px;color:#666;font-size:14px;">Here's what's happening on your friends' shelves this week, all in one place.</p>
      ${newSection}
      ${readSection}
      <div style="text-align:center;margin:32px 0 8px;">
        <a href="${appUrl}/dashboard" style="display:inline-block;background:#8B4513;color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:600;font-size:15px;">Browse Your Friends' Books →</a>
      </div>
    </div>
    <div style="padding:20px 32px;border-top:1px solid #f0ebe4;text-align:center;background:#faf8f5;">
      <p style="margin:0;color:#aaa;font-size:11px;">You're receiving this weekly digest because you have friends on <a href="${appUrl}" style="color:#8B4513;text-decoration:none;">Shelf</a>.</p>
    </div>
  </div>
</body></html>`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Pull all pending digestible events.
    const pending = await base44.asServiceRole.entities.NotificationQueue.filter({
      status: 'pending',
      category: 'digestible',
    });

    // Group queued events by recipient.
    const byRecipient = {};
    for (const item of pending) {
      if (!item.recipient_email) continue;
      const key = item.recipient_email.toLowerCase();
      if (!byRecipient[key]) byRecipient[key] = [];
      byRecipient[key].push(item);
    }

    // Resolve recipient display names.
    const allUsers = await base44.asServiceRole.entities.User.list();
    const nameByEmail = {};
    for (const u of allUsers) {
      if (u.email) nameByEmail[u.email.toLowerCase()] = u.full_name?.split(' ')[0] || u.email.split('@')[0];
    }

    // Build each user's accepted-friend set from the connection graph.
    const connections = await base44.asServiceRole.entities.Connection.filter({ status: 'accepted' });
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
    const personalBooks = await base44.asServiceRole.entities.Book.filter({ status: 'personal' });
    const libraries = await base44.asServiceRole.entities.Library.list();
    const libById = {};
    for (const l of libraries) libById[l.id] = l;

    const readingByOwner = {}; // owner email(lower) -> { name, shelf_url, books[] }
    for (const b of personalBooks) {
      const owner = (b.owner_email || '').toLowerCase();
      if (!owner) continue;
      const lib = libById[b.library_id];
      const shelfUrl = lib
        ? `${appUrl}/shelf/${lib.owner_username || owner.split('@')[0]}/${lib.slug}`
        : `${appUrl}/dashboard`;
      if (!readingByOwner[owner]) {
        readingByOwner[owner] = { name: nameByEmail[owner] || owner.split('@')[0], shelf_url: shelfUrl, books: [] };
      }
      readingByOwner[owner].books.push({ title: b.title, author: b.author, cover_image: b.cover_image, shelf_url: shelfUrl });
    }

    // Recipients = anyone with queued events OR at least one friend, so the
    // digest goes out weekly even when no new books were added.
    const recipientEmails = new Set([
      ...Object.keys(byRecipient),
      ...Object.keys(friendsOf),
    ]);

    let emailsSent = 0;
    let eventsProcessed = 0;

    for (const email of recipientEmails) {
      const events = byRecipient[email] || [];

      // Skip recipients who have unsubscribed from marketing emails, but
      // still mark their queued events processed so the queue drains.
      if (await shouldSkipEmail(base44, email, "marketing")) {
        for (const id of events.map(e => e.id)) {
          await base44.asServiceRole.entities.NotificationQueue.update(id, {
            status: 'processed',
            processed_at: new Date().toISOString(),
          });
        }
        continue;
      }

      // Collect this recipient's friends' currently-reading books.
      const readingByFriend = {};
      for (const friendEmail of (friendsOf[email] || [])) {
        const r = readingByOwner[friendEmail];
        if (r && r.books.length > 0) {
          readingByFriend[r.name] = { shelf_url: r.shelf_url, books: r.books };
        }
      }

      const html = buildEmail({ recipientName: nameByEmail[email], events, readingByFriend });
      const idsToMark = events.map(e => e.id);

      try {
        if (html) {
          await sendEmail({
            to: email,
            subject: `📚 Your weekly Shelf digest`,
            html,
          });
          emailsSent++;
        }
        // Mark these events processed whether or not they produced visible content,
        // so they don't linger in the queue forever.
        for (const id of idsToMark) {
          await base44.asServiceRole.entities.NotificationQueue.update(id, {
            status: 'processed',
            processed_at: new Date().toISOString(),
          });
          eventsProcessed++;
        }
      } catch (err) {
        console.error(`Failed digest for ${email}:`, err.message);
        for (const id of idsToMark) {
          await base44.asServiceRole.entities.NotificationQueue.update(id, { status: 'failed' });
        }
      }
    }

    return Response.json({ success: true, emailsSent, eventsProcessed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});