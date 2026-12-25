import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, callout, esc } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";
import { waiting } from "./shared/inviteOnly.ts";
import { reminderRun } from "./shared/shabbat.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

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

function buildEmail({ recipientName, friendCount, kit }) {
  const { t, tn, renderEmail, greeting, list } = kit;
  const friendsUrl = `${appUrl}/friends`;
  const remaining = FRIEND_GOAL - friendCount;

  // Escalated, warmer copy when they have only one friend.
  const intro = friendCount === 0
    ? t("You haven't connected with any friends on Shelf yet. Once you add a few, you'll see the books on their shelves and they'll see yours.")
    : friendCount === 1
    ? t("You've got your first friend on Shelf. Nice start! Books get a lot more fun to share once you have a few more people in your circle.")
    : t("You're on your way! You have {friendCount} friends on Shelf. A handful more and there'll be plenty of books flowing both ways.", { friendCount });

  return renderEmail({
    appUrl,
    preheader: t("More friends means more books to borrow and share. Adding one takes seconds."),
    eyebrow: t("More friends, more books"),
    heading: t("Add a few more friends"),
    bodyHtml:
      greeting(recipientName) +
      paragraph(esc(intro)) +
      callout(
        `<div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:700;margin:0 0 8px;">${t("Adding a friend takes seconds:")}</div>` +
        list([
          t("Open your <strong>Friends</strong> page."),
          t("Under <strong>Invite on WhatsApp</strong>, get your invite message and send it to a friend. An email address works too."),
          t("They tap the link and press send, and you can see each other's books. No app or password needed."),
        ], true).replace('margin:0 0 20px', 'margin:0'),
        'green'
      ) +
      paragraph(tn(remaining,
        "Add {count} more friend to reach {goal}, the sweet spot where there's almost always something good to borrow.",
        "Add {count} more friends to reach {goal}, the sweet spot where there's almost always something good to borrow.",
        { goal: FRIEND_GOAL })),
    cta: { label: t("Add friends"), url: friendsUrl },
    footerNote: t("You're receiving this because you have fewer than {goal} friends on Shelf.", { goal: FRIEND_GOAL }),
  });
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'sendFewFriendsNudge');

    // Only re-send if the last nudge was more than ~29 days ago (monthly cadence,
    // with a little slack so a slightly-early run doesn't skip everyone).
    const now = run.now;
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 29);

    const [allUsers, allConnections] = await Promise.all([
      api.asServiceRole.entities.User.list(),
      api.asServiceRole.entities.Connection.list(),
    ]);

    const acceptedConnections = allConnections.filter(c => c.status === 'accepted');

    let emailsSent = 0;
    let skipped = 0;

    for (const user of allUsers) {
      if (!hasInbox(user.email) || waiting(user)) { skipped++; continue; }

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

      if (await shouldSkipEmail(api, user.email, "marketing")) { skipped++; continue; }

      if (await run.skip(user.email)) { skipped++; continue; }

      const kit = emailKit(userLang(user));
      const { t, tn, subjectLine } = kit;
      try {
        await sendEmail({
          to: user.email,
          subject: subjectLine(friendCount === 0
            ? t("Add a friend on Shelf to start sharing books 📚")
            : tn(FRIEND_GOAL - friendCount, "You're {count} friend away from more books to borrow", "You're {count} friends away from more books to borrow")),
          html: buildEmail({
            recipientName: user.full_name?.split(' ')[0] || user.email.split('@')[0],
            friendCount,
            kit,
          }),
        });
        await api.asServiceRole.entities.User.update(user.id, {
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