import { createClientFromRequest } from '../server/client.js';
import { joinedList } from '../server/agent/groupJoins.js';
import { adminMembership, normEmail, publicName } from "./shared/groups.ts";
import { sendOpened } from "./shared/groupOpened.ts";
import { JOINED, heldBack, joinsDue, tooOld } from "./shared/groupJoins.ts";
import { canSendNow, onShabbat, placesOf } from "./shared/shabbat.ts";
import { alertContact, sendAlert } from "./shared/whatsappAlerts.ts";

// Every 10 minutes: Dewey tells group admins on WhatsApp who joined. When: shared/groupJoins.ts.
// Members of a new group also hear here that it opened (shared/groupOpened.ts).
// Admins without WhatsApp alerts have the notification on the website.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const { GroupMembership, LendingGroup, NotificationQueue, User } = entities;
    const now = new Date();
    const opened = await sendOpened(api, now);
    const pending = await NotificationQueue.filter({ category: JOINED, status: 'pending' }, 'created_date', 5000);
    if (!pending.length) return Response.json({ sent: 0, opened });
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const recent = await NotificationQueue.filter({ category: JOINED, status: 'processed', processed_at: { $gte: hourAgo } }, null, 5000);

    let sent = 0;
    for (const rows of joinsDue(pending, recent, now)) {
      try {
        const [{ recipient_email: email, payload: { group_id } }] = rows;
        const close = async (status) => {
          for (const r of rows) await NotificationQueue.update(r.id, { status, processed_at: now.toISOString() });
        };
        const [group] = await LendingGroup.filter({ id: group_id }, null, 1);
        if (!group || !(await adminMembership(api, group_id, email)) || !(await alertContact(api, email))) { await close('skipped'); continue; }
        // When Shabbat is over, then, but not in the middle of the night.
        if (heldBack(rows, now) ? !canSendNow(await placesOf(entities, email), now) : await onShabbat(entities, email, now)) continue;

        // Whoever left again meanwhile isn't mentioned.
        const joined = await GroupMembership.filter({ id: { $in: rows.map((r) => r.payload.membership_id) }, status: 'active' });
        if (!joined.length) { await close('skipped'); continue; }
        const users = await User.filter({ email: { $in: joined.map((m) => normEmail(m.user_email)) } });
        const names = rows.map((r) => joined.find((m) => m.id === r.payload.membership_id)).filter(Boolean)
          .map((m) => publicName(users.find((u) => normEmail(u.email) === normEmail(m.user_email))?.full_name, publicName(m.user_name, 'A member')));

        const alerted = await sendAlert(api, email, 'group_joined', (lang) => [joinedList(names, lang), group.name], { key: rows[0].id });
        if (alerted) { await close('processed'); sent++; }
        else if (tooOld(rows, now)) await close('failed'); // else the next run tries again
      } catch (e) {
        console.error('group joins', e.message);
      }
    }
    return Response.json({ sent, opened });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
