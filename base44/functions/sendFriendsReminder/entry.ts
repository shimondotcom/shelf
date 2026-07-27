import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { shouldSkipEmail } from "../../shared/emailUnsubscribe.ts";

const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";
const MIN_FRIENDS = 3;

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Window: users who signed up between 7 and 8 days ago.
    // Running daily, this catches each user exactly once around their 1-week mark.
    const now = new Date();
    const windowEnd = new Date(now);
    windowEnd.setDate(windowEnd.getDate() - 7);
    const windowStart = new Date(now);
    windowStart.setDate(windowStart.getDate() - 8);

    const [allUsers, allConnections] = await Promise.all([
      base44.asServiceRole.entities.User.list(),
      base44.asServiceRole.entities.Connection.list(),
    ]);

    const acceptedConnections = allConnections.filter(c => c.status === 'accepted');

    let emailsSent = 0;
    let skipped = 0;

    for (const user of allUsers) {
      if (!user.email || !user.created_date) { skipped++; continue; }

      // Already reminded — never send twice.
      if (user.friends_reminder_sent_at) { skipped++; continue; }

      const signedUp = new Date(user.created_date.endsWith('Z') ? user.created_date : user.created_date + 'Z');
      if (signedUp < windowStart || signedUp >= windowEnd) { skipped++; continue; }

      // Count this user's accepted friends.
      const friendCount = acceptedConnections.filter(
        c => c.requester_email === user.email || c.recipient_email === user.email
      ).length;

      if (friendCount >= MIN_FRIENDS) { skipped++; continue; }

      if (await shouldSkipEmail(base44, user.email, "marketing")) { skipped++; continue; }

      try {
        await base44.asServiceRole.functions.invoke('sendTemplatedEmail', {
          template_key: 'friends_onboarding_reminder',
          to: user.email,
          vars: {
            recipient_name: user.full_name?.split(' ')[0] || user.email.split('@')[0],
            app_url: appUrl,
          },
        });
        await base44.asServiceRole.entities.User.update(user.id, {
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