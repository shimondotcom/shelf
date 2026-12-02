import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { appendUnsubscribeLink, shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";
import { renderEmail, greeting, paragraph, callout, list, esc } from "../../shared/emailLayout.ts";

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
  const intro = friendCount === 0
    ? `You haven't connected with any friends on Shelf yet. Once you add a few, you'll see the books on their shelves and they'll see yours.`
    : friendCount === 1
    ? `You've got your first friend on Shelf. Nice start! Books get a lot more fun to share once you have a few more people in your circle.`
    : `You're on your way! You have ${friendCount} friend${friendCount !== 1 ? 's' : ''} on Shelf. A handful more and there'll be plenty of books flowing both ways.`;

  return renderEmail({
    appUrl,
    preheader: `More friends means more books to borrow and share. Adding one takes seconds.`,
    eyebrow: 'More friends, more books',
    heading: 'Add a few more friends',
    bodyHtml:
      greeting(recipientName) +
      paragraph(esc(intro)) +
      callout(
        `<div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;margin:0 0 8px;">Adding a friend takes seconds:</div>` +
        list([
          `Open your <strong>Friends</strong> page.`,
          `Type in your friend's email address.`,
          `That's it: they're connected, and you can see each other's books.`,
        ], true).replace('margin:0 0 20px', 'margin:0'),
        'green'
      ) +
      paragraph(`Add ${remaining} more friend${remaining !== 1 ? 's' : ''} to reach ${FRIEND_GOAL}, the sweet spot where there's almost always something good to borrow.`),
    cta: { label: 'Add friends', url: friendsUrl },
    footerNote: `You're receiving this because you have fewer than ${FRIEND_GOAL} friends on Shelf.`,
  });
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
          subject: friendCount === 0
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