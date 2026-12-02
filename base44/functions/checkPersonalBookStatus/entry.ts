import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { renderEmail, greeting, paragraph, bookCard } from "../../shared/emailLayout.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

// Books sitting in "personal" (currently reading) longer than this get a check-in.
const STALE_DAYS = 30;

async function sendEmail({ to, subject, html }) {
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

// Stored timestamps may lack a timezone suffix — treat those as UTC.
function parseUTC(s) {
  if (!s) return null;
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
  return new Date(hasZone ? s : s + "Z");
}

function buildEmail({ recipientName, book }) {
  const makeAvailableUrl = `${appUrl}/make-available/${book.id}`;
  return renderEmail({
    appUrl,
    preheader: `Finished "${book.title}"? Freeing it up lets your friends borrow it.`,
    eyebrow: 'Quick check-in',
    heading: 'Still reading this one?',
    bodyHtml:
      greeting(recipientName) +
      paragraph(`You marked this book as <strong>currently reading</strong> a little while ago. If you've finished, freeing it up lets your friends borrow it.`) +
      bookCard({ title: book.title, author: book.author, cover: book.cover_image }),
    cta: { label: 'Make it available to borrow', url: makeAvailableUrl },
    afterCtaHtml: paragraph('Still reading? No action needed. Just keep enjoying it.', { muted: true, small: true, margin: '12px 0 0' }),
    footerNote: 'A friendly check-in from Shelf to keep your library fresh.',
  });
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const personalBooks = await base44.asServiceRole.entities.Book.filter({ status: 'personal' });

    const cutoff = Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000;
    const stale = personalBooks.filter((b) => {
      const updated = parseUTC(b.status_updated_at || b.updated_date);
      return updated && updated.getTime() < cutoff;
    });

    if (stale.length === 0) {
      return Response.json({ success: true, emailsSent: 0, staleBooks: 0 });
    }

    // Resolve owner display names.
    const allUsers = await base44.asServiceRole.entities.User.list();
    const nameByEmail = {};
    for (const u of allUsers) {
      if (u.email) nameByEmail[u.email.toLowerCase()] = u.full_name?.split(' ')[0] || u.email.split('@')[0];
    }

    let emailsSent = 0;
    for (const book of stale) {
      const ownerEmail = book.owner_email;
      if (!ownerEmail) continue;
      try {
        await sendEmail({
          to: ownerEmail,
          subject: `📚 Still reading "${book.title}"?`,
          html: buildEmail({ recipientName: nameByEmail[ownerEmail.toLowerCase()], book }),
        });
        emailsSent++;
      } catch (err) {
        console.error(`Failed check-in for book ${book.id}:`, err.message);
      }
    }

    return Response.json({ success: true, emailsSent, staleBooks: stale.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});