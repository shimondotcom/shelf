// Generated from functions/sendGroupJoins.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { joinedList } from "../agent/groupJoins.js";
import { adminMembership, normEmail, publicName } from "../shared/groups.js";
import { sendOpened } from "../shared/groupOpened.js";
import { JOINED, heldBack, joinsDue, tooOld } from "../shared/groupJoins.js";
import { canSendNow, onShabbat, placesOf } from "../shared/shabbat.js";
import { alertContact, sendAlert } from "../shared/whatsappAlerts.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const { GroupMembership, LendingGroup, NotificationQueue, User } = entities;
    const now = /* @__PURE__ */ new Date();
    const opened = await sendOpened(api, now);
    const pending = await NotificationQueue.filter({ category: JOINED, status: "pending" }, "created_date", 5e3);
    if (!pending.length) return Response.json({ sent: 0, opened });
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1e3).toISOString();
    const recent = await NotificationQueue.filter({ category: JOINED, status: "processed", processed_at: { $gte: hourAgo } }, null, 5e3);
    let sent = 0;
    for (const rows of joinsDue(pending, recent, now)) {
      try {
        const [{ recipient_email: email, payload: { group_id } }] = rows;
        const close = async (status) => {
          for (const r of rows) await NotificationQueue.update(r.id, { status, processed_at: now.toISOString() });
        };
        const [group] = await LendingGroup.filter({ id: group_id }, null, 1);
        if (!group || !await adminMembership(api, group_id, email) || !await alertContact(api, email)) {
          await close("skipped");
          continue;
        }
        if (heldBack(rows, now) ? !canSendNow(await placesOf(entities, email), now) : await onShabbat(entities, email, now)) continue;
        const joined = await GroupMembership.filter({ id: { $in: rows.map((r) => r.payload.membership_id) }, status: "active" });
        if (!joined.length) {
          await close("skipped");
          continue;
        }
        const users = await User.filter({ email: { $in: joined.map((m) => normEmail(m.user_email)) } });
        const names = rows.map((r) => joined.find((m) => m.id === r.payload.membership_id)).filter(Boolean).map((m) => publicName(users.find((u) => normEmail(u.email) === normEmail(m.user_email))?.full_name, publicName(m.user_name, "A member")));
        const alerted = await sendAlert(api, email, "group_joined", (lang) => [joinedList(names, lang), group.name], { key: rows[0].id });
        if (alerted) {
          await close("processed");
          sent++;
        } else if (tooOld(rows, now)) await close("failed");
      } catch (e) {
        console.error("group joins", e.message);
      }
    }
    return Response.json({ sent, opened });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
