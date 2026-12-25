import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";
import { waiting } from "./shared/inviteOnly.ts";
import { reminderRun } from "./shared/shabbat.ts";

const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
const MIN_FRIENDS = 3;

// The English version is the saved "friends_onboarding_reminder" template, which admins
// can edit. The other languages are translations of its default text.
async function sendTranslated(api, user, recipientName) {
  const { t, subjectLine, renderEmail, greeting, signoff } = emailKit(userLang(user));
  await api.asServiceRole.integrations.Core.SendEmail({
    to: user.email,
    subject: subjectLine(t("Shelf is better with friends! 📚")),
    body: appendUnsubscribeLink(renderEmail({
      appUrl,
      preheader: t("Shelf comes to life when a few friends are connected. Adding one takes a moment."),
      eyebrow: t("Better with friends"),
      heading: t("Shelf is better with friends"),
      bodyHtml:
        greeting(recipientName) +
        paragraph(t("We've noticed you've been exploring your Shelf library, but it looks like you haven't connected with many friends yet.")) +
        paragraph(t("Shelf really comes to life when you can browse, borrow, and lend books within your own circle. Having just a few friends connected makes it much easier to find your next great read or share your own collection.")),
      cta: { label: t("Add your friends"), url: `${appUrl}/friends` },
      afterCtaHtml:
        paragraph(t("The quickest way is WhatsApp: get your invite message on the Friends page and send it to 3 friends who love books. They tap the link and press send, and you're connected."), { margin: '16px 0 0' }) +
        signoff(t("Happy reading!")),
      footerNote: t("You're receiving this because you recently joined Shelf."),
    }), user.email),
  });
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'sendFriendsReminder');

    // Window: users who signed up between 7 and 8 days ago.
    // Running daily, this catches each user exactly once around their 1-week mark.
    const now = run.now;
    const windowEnd = new Date(now);
    windowEnd.setDate(windowEnd.getDate() - 7);
    const windowStart = new Date(now);
    windowStart.setDate(windowStart.getDate() - 8);

    const [allUsers, allConnections] = await Promise.all([
      api.asServiceRole.entities.User.list(),
      api.asServiceRole.entities.Connection.list(),
    ]);

    const acceptedConnections = allConnections.filter(c => c.status === 'accepted');

    let emailsSent = 0;
    let skipped = 0;

    for (const user of allUsers) {
      if (!hasInbox(user.email) || !user.created_date || waiting(user)) { skipped++; continue; }

      // Already reminded — never send twice.
      if (user.friends_reminder_sent_at) { skipped++; continue; }

      const signedUp = new Date(user.created_date.endsWith('Z') ? user.created_date : user.created_date + 'Z');
      if (signedUp < windowStart || signedUp >= windowEnd) { skipped++; continue; }

      // Count this user's accepted friends.
      const friendCount = acceptedConnections.filter(
        c => c.requester_email === user.email || c.recipient_email === user.email
      ).length;

      if (friendCount >= MIN_FRIENDS) { skipped++; continue; }

      if (await shouldSkipEmail(api, user.email, "marketing")) { skipped++; continue; }

      if (await run.skip(user.email)) { skipped++; continue; }

      try {
        const recipientName = user.full_name?.split(' ')[0] || user.email.split('@')[0];
        if (userLang(user) === 'en') {
          await api.asServiceRole.functions.invoke('sendTemplatedEmail', {
            template_key: 'friends_onboarding_reminder',
            to: user.email,
            vars: { recipient_name: recipientName, app_url: appUrl },
          });
        } else {
          await sendTranslated(api, user, recipientName);
        }
        await api.asServiceRole.entities.User.update(user.id, {
          friends_reminder_sent_at: new Date().toISOString(),
        });
        emailsSent++;
      } catch (err) {
        console.error(`Failed to send friends reminder to ${user.email}:`, err.message);
      }
    }

    return Response.json({ success: true, emailsSent, skipped });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});