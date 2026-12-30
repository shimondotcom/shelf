// Tells the members of a new group that it's open, once each, on WhatsApp or by email. Runs with
// sendGroupJoins every 10 minutes, so that nobody hears about it at night or on Shabbat.
import { askForBooks, booksToBorrow } from "../../server/agent/groupBooks.js";
import { say } from "../../server/agent/lang.js";
import { emailKit, emailLang } from "./emailLanguage.ts";
import { paragraph, strong } from "./emailLayout.ts";
import { shouldSkipEmail } from "./emailUnsubscribe.ts";
import { OPENED } from "./groupGoal.ts";
import { JOINED } from "./groupJoins.ts";
import { activeMembership, groupSharedBooks, normEmail, sendGroupEmail } from "./groups.ts";
import { household } from "./household.ts";
import { canSendNow, placesOf } from "./shabbat.ts";
import { alertContact, alsoEmail, channelNote, hasInbox, sendAlert } from "./whatsappAlerts.ts";

const GIVE_UP = 3 * 24 * 60 * 60 * 1000;
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");

async function emailOpened(api, to, group, total, alerted) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || (await shouldSkipEmail(api, to, "marketing"))) return;
  const { t, tn, subjectLine, renderEmail } = emailKit(await emailLang(api, to));
  await sendGroupEmail(apiKey, to, subjectLine(t("{groupName} is open", { groupName: group.name })), renderEmail({
    appUrl: APP_URL(),
    preheader: t("You can all borrow each other's books now."),
    eyebrow: t("Your groups"),
    heading: t("{groupName} is open", { groupName: group.name }),
    bodyHtml:
      paragraph(t("{goal} friends have joined {groupName}. You can all borrow each other's books now.", { goal: group.goal, groupName: strong(group.name) })) +
      paragraph(total ? tn(total, "There's {count} book you can borrow.", "There are {count} books you can borrow.") : t("Nobody has added books yet, so you can be the first.")),
    cta: { label: t("Open the group"), url: `${APP_URL()}/groups/${group.id}` },
    footerNote: channelNote(t, alerted),
  }));
}

export async function sendOpened(api, now = new Date()) {
  const { entities } = api.asServiceRole;
  const { LendingGroup, NotificationQueue } = entities;
  const rows = await NotificationQueue.filter({ category: OPENED, status: "pending" }, "created_date", 5000);
  let sent = 0;
  for (const row of rows) {
    try {
      const email = row.recipient_email;
      const { group_id } = row.payload;
      const close = (status) => NotificationQueue.update(row.id, { status, processed_at: now.toISOString() });
      const [group] = await LendingGroup.filter({ id: group_id }, null, 1);
      if (!group || !(await activeMembership(api, group_id, email))) { await close("skipped"); continue; }
      if (!canSendNow(await placesOf(entities, email), now)) continue;

      const [books, mine] = await Promise.all([groupSharedBooks(api, group_id), household(entities, email)]);
      const total = books.filter((b) => b.status === "available" && !mine.includes(normEmail(b.owner_email))).length;
      const own = (await entities.Book.filter({ owner_email: { $in: mine } }, null, 1)).length;
      const alerted = await sendAlert(api, email, "group_opened", [group.name], {
        key: row.id,
        recentText: (lang) => [
          say(lang, "🎉 {name} is open! {goal} friends are in, so you can all borrow from each other now.", { name: group.name, goal: group.goal }),
          booksToBorrow(lang, total), !own && askForBooks(lang, total),
        ].filter(Boolean).join(" "),
      });
      if (await alsoEmail(api, email, alerted)) await emailOpened(api, email, group, total, alerted);
      // WhatsApp may take it later, once they write or the template is approved.
      else if (!alerted && !hasInbox(email) && (await alertContact(api, email)) && now.getTime() - new Date(row.created_date).getTime() < GIVE_UP) continue;
      // That their last friend joined is the same news, so admins don't get it as well.
      for (const r of await NotificationQueue.filter({ category: JOINED, status: "pending", recipient_email: email })) {
        if (r.payload.group_id === group_id && alerted) await NotificationQueue.update(r.id, { status: "skipped", processed_at: now.toISOString() });
      }
      await close("processed");
      sent++;
    } catch (e) {
      console.error("group opened", e.message);
    }
  }
  return sent;
}
