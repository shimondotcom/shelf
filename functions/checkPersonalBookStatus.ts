import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";
import { reminderRun } from "./shared/shabbat.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

// Books sitting in "personal" (currently reading) longer than this get a check-in.
const STALE_DAYS = 30;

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

// Stored timestamps may lack a timezone suffix — treat those as UTC.
function parseUTC(s) {
  if (!s) return null;
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
  return new Date(hasZone ? s : s + "Z");
}

function buildEmail({ recipientName, book, kit }) {
  const { t, renderEmail, greeting, bookCard } = kit;
  const makeAvailableUrl = `${appUrl}/make-available/${book.id}`;
  return renderEmail({
    appUrl,
    preheader: t("Finished \"{title}\"? Freeing it up lets your friends borrow it.", { title: book.title }),
    eyebrow: t("Quick check-in"),
    heading: t("Still reading this one?"),
    bodyHtml:
      greeting(recipientName) +
      paragraph(t("You marked this book as <strong>currently reading</strong> a little while ago. If you've finished, freeing it up lets your friends borrow it.")) +
      bookCard({ title: book.title, author: book.author, cover: book.cover_image }),
    cta: { label: t("Make it available to borrow"), url: makeAvailableUrl },
    afterCtaHtml: paragraph(t("Still reading? No action needed. Just keep enjoying it."), { muted: true, small: true, margin: '12px 0 0' }),
    footerNote: t("A friendly check-in from Shelf to keep your library fresh."),
  });
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'checkPersonalBookStatus');

    const personalBooks = (await api.asServiceRole.entities.Book.filter({ status: 'personal' }))
      .filter((b) => !b.only_me); // kept to themselves, not being read

    const cutoff = run.now.getTime() - STALE_DAYS * 24 * 60 * 60 * 1000;
    const stale = personalBooks.filter((b) => {
      const updated = parseUTC(b.status_updated_at || b.updated_date);
      return updated && updated.getTime() < cutoff;
    });

    if (stale.length === 0) {
      return Response.json({ success: true, emailsSent: 0, staleBooks: 0 });
    }

    // Resolve owner display names.
    const allUsers = await api.asServiceRole.entities.User.list();
    const nameByEmail = {};
    const langByEmail = {};
    for (const u of allUsers) {
      if (!u.email) continue;
      nameByEmail[u.email.toLowerCase()] = u.full_name?.split(' ')[0] || u.email.split('@')[0];
      langByEmail[u.email.toLowerCase()] = userLang(u);
    }

    let emailsSent = 0;
    for (const book of stale) {
      const ownerEmail = book.owner_email;
      if (!hasInbox(ownerEmail) || await shouldSkipEmail(api, ownerEmail, "marketing")) continue;
      if (await run.skip(ownerEmail)) continue;
      const kit = emailKit(langByEmail[ownerEmail.toLowerCase()]);
      const { t, subjectLine } = kit;
      try {
        await sendEmail({
          to: ownerEmail,
          subject: subjectLine(t("📚 Still reading \"{title}\"?", { title: book.title })),
          html: buildEmail({ recipientName: nameByEmail[ownerEmail.toLowerCase()], book, kit }),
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