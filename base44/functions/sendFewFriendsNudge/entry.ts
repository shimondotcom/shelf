import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

// Users with fewer than this many friends get nudged monthly.
const FRIEND_GOAL = 5;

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

function buildEmail({ recipientName, friendCount }) {
  const friendsUrl = `${appUrl}/friends`;
  const remaining = FRIEND_GOAL - friendCount;

  // Escalated, warmer copy when they have only one friend.
  const intro = friendCount <= 1
    ? `You've got your first friend on Shelf — nice start! Books get a lot more fun to share once you have a few more people in your circle.`
    : `You're on your way! You have ${friendCount} friend${friendCount !== 1 ? 's' : ''} on Shelf. A handful more and there'll be plenty of books flowing both ways.`;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#333;background:#faf8f5;margin:0;padding:0;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

    <div style="background:linear-gradient(135deg,#6b3a2a 0%,#8B4513 100%);padding:32px 32px 24px;text-align:center;">
      <div style="font-size:36px;margin-bottom:6px;">🤝</div>
      <h1 style="margin:0;color:#fff;font-family:Georgia,serif;font-size:26px;font-weight:400;">Add a few more friends</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:14px;">More friends means more books to borrow &amp; share</p>
    </div>

    <div style="padding:28px 32px;">
      <p style="margin:0 0 4px;color:#4a3728;">Hi ${recipientName || 'there'},</p>
      <p style="margin:0 0 18px;color:#666;font-size:14px;">${intro}</p>

      <div style="background:#f7f2ec;border:1px solid #ece3d8;border-radius:12px;padding:20px;margin:0 0 22px;">
        <div style="font-size:15px;font-weight:600;color:#2c1810;margin-bottom:10px;">Adding a friend takes seconds:</div>
        <ol style="margin:0;padding-left:20px;color:#4a3728;font-size:14px;">
          <li style="margin-bottom:6px;">Open your <strong>Friends</strong> page.</li>
          <li style="margin-bottom:6px;">Type in your friend's email address.</li>
          <li>That's it — they're connected, and you can see each other's books.</li>
        </ol>
      </div>

      <p style="margin:0 0 22px;color:#666;font-size:14px;">Add ${remaining} more friend${remaining !== 1 ? 's' : ''} to reach ${FRIEND_GOAL} — the sweet spot where there's almost always something good to borrow.</p>

      <div style="text-align:center;margin:0 0 8px;">
        <a href="${friendsUrl}" style="display:inline-block;background:#8B4513;color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:600;font-size:15px;">Add Friends →</a>
      </div>
    </div>

    <div style="padding:20px 32px;border-top:1px solid #f0ebe4;text-align:center;background:#faf8f5;">
      <p style="margin:0;color:#aaa;font-size:11px;">You're receiving this because you have fewer than ${FRIEND_GOAL} friends on <a href="${appUrl}" style="color:#8B4513;text-decoration:none;">Shelf</a>.</p>
    </div>
  </div>
</body></html>`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Only re-send if the last nudge was more than ~29 days ago (monthly cadence,
    // with a little slack so a slightly-early run doesn't skip everyone).
    const now = new Date();
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 29);

    const [allUsers, allConnections] = await Promise.all([
      base44.asServiceRole.entities.User.list(),
      base44.asServiceRole.entities.Connection.list(),
    ]);

    const acceptedConnections = allConnections.filter(c => c.status === 'accepted');

    let emailsSent = 0;
    let skipped = 0;

    for (const user of allUsers) {
      if (!user.email) { skipped++; continue; }

      const friendCount = acceptedConnections.filter(
        c => c.requester_email === user.email || c.recipient_email === user.email
      ).length;

      // Enough friends already — nothing to nudge.
      if (friendCount >= FRIEND_GOAL) { skipped++; continue; }

      // Weekly cadence guard.
      if (user.friends_nudge_last_sent_at) {
        const last = new Date(user.friends_nudge_last_sent_at);
        if (last >= cutoff) { skipped++; continue; }
      }

      if (await shouldSkipEmail(base44, user.email, "marketing")) { skipped++; continue; }

      try {
        await sendEmail({
          to: user.email,
          subject: friendCount <= 1
            ? "Add a friend on Shelf to start sharing books 📚"
            : `You're ${FRIEND_GOAL - friendCount} friend${FRIEND_GOAL - friendCount !== 1 ? 's' : ''} away from more books to borrow`,
          html: buildEmail({
            recipientName: user.full_name?.split(' ')[0] || user.email.split('@')[0],
            friendCount,
          }),
        });
        await base44.asServiceRole.entities.User.update(user.id, {
          friends_nudge_last_sent_at: new Date().toISOString(),
        });
        emailsSent++;
      } catch (err) {
        console.error(`Failed to send friends nudge to ${user.email}:`, err.message);
      }
    }

    return Response.json({ success: true, emailsSent, skipped });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});