import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelfshare.org>";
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
  const cover = book.cover_image
    ? `<img src="${book.cover_image}" alt="" style="width:90px;height:133px;object-fit:cover;border-radius:8px;border:1px solid #e0d8cf;box-shadow:0 3px 10px rgba(0,0,0,0.14);display:block;">`
    : `<div style="width:90px;height:133px;background:#f5f0eb;border-radius:8px;border:1px solid #e0d8cf;display:table;"><div style="display:table-cell;vertical-align:middle;text-align:center;font-size:30px;">📖</div></div>`;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#333;background:#faf8f5;margin:0;padding:0;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:linear-gradient(135deg,#6b3a2a 0%,#8B4513 100%);padding:32px;text-align:center;">
      <div style="font-size:36px;margin-bottom:6px;">📚</div>
      <h1 style="margin:0;color:#fff;font-family:Georgia,serif;font-size:24px;font-weight:400;">Still reading this one?</h1>
    </div>
    <div style="padding:28px 32px;">
      <p style="margin:0 0 20px;color:#4a3728;">Hi ${recipientName || 'there'},</p>
      <p style="margin:0 0 20px;color:#666;font-size:14px;">You marked this book as <strong>currently reading</strong> a little while ago. If you've finished, freeing it up lets your friends borrow it.</p>
      <table cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr>
        <td style="vertical-align:top;padding-right:16px;">${cover}</td>
        <td style="vertical-align:top;">
          <div style="font-size:16px;font-weight:600;color:#2c1810;">${book.title}</div>
          ${book.author ? `<div style="font-size:13px;color:#888;margin-top:4px;">${book.author}</div>` : ''}
        </td>
      </tr></table>
      <div style="text-align:center;margin:8px 0;">
        <a href="${makeAvailableUrl}" style="display:inline-block;background:#8B4513;color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:600;font-size:15px;">Make it available to borrow →</a>
      </div>
      <p style="margin:20px 0 0;color:#999;font-size:13px;text-align:center;">Still reading? No action needed — just keep enjoying it.</p>
    </div>
    <div style="padding:20px 32px;border-top:1px solid #f0ebe4;text-align:center;background:#faf8f5;">
      <p style="margin:0;color:#aaa;font-size:11px;">A friendly check-in from <a href="${appUrl}" style="color:#8B4513;text-decoration:none;">Shelf</a> to keep your library fresh.</p>
    </div>
  </div>
</body></html>`;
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