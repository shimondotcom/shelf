import { paragraph, strong, esc } from "./emailLayout.js";
import { emailKit, emailLang } from "./emailLanguage.js";
import { shouldSkipEmail } from "./emailUnsubscribe.js";
import { activeMembership, normEmail, publicEmail, publicName, sendGroupEmail } from "./groups.js";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.js";
const DAY = 24 * 60 * 60 * 1e3;
const AFTER_NO = 30 * DAY;
const DAILY = 5;
const WORDS = 300;
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");
const cleanWords = (words) => String(words || "").replace(/\S*(?:https?:|www\.)\S*|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|co|il|is|me|ru|info|biz|xyz|link|ly)\b\S*/gi, "").replace(/\s+/g, " ").trim().slice(0, WORDS);
const time = (date) => new Date(date || 0).getTime();
const stillAsked = (r, now) => r.status === "pending" || r.status === "declined" && now - time(r.decided_at) < AFTER_NO;
async function askToJoin(api, user, group, words, now = Date.now()) {
  const { entities } = api.asServiceRole;
  const email = normEmail(user.email);
  if (await activeMembership(api, group.id, email)) return { status: "member" };
  const requests = await entities.GroupJoinRequest.filter({ requester_email: email });
  if (requests.some((r) => r.group_id === group.id && stillAsked(r, now))) return { status: "pending" };
  const message = cleanWords(words);
  if (requests.filter((r) => now - time(r.created_date) < DAY).length >= DAILY) return { status: "too_many" };
  const request = await entities.GroupJoinRequest.create({
    group_id: group.id,
    group_name: group.name,
    requester_email: email,
    requester_name: user.full_name || publicEmail(email),
    message,
    status: "pending"
  });
  await tellAdminsAsked(api, group, request);
  return { status: "pending" };
}
const NOTHING = { en: "(no message)", he: "(\u05D1\u05DC\u05D9 \u05D4\u05D5\u05D3\u05E2\u05D4)" };
async function tellAdminsAsked(api, group, request) {
  const { entities } = api.asServiceRole;
  const name = publicName(request.requester_name, "Someone");
  const admins = await entities.GroupMembership.filter({ group_id: group.id, role: "admin", status: "active" });
  await Promise.all(admins.map(async ({ user_email: to }) => {
    try {
      await entities.Notification.create({
        recipient_email: to,
        type: "group_request",
        title: "Someone wants to join your group",
        message: `${name} asked to join ${group.name}.`,
        group_id: group.id,
        read: false
      });
      const alerted = await sendAlert(
        api,
        to,
        "group_request",
        (lang) => [name, group.name, request.message || NOTHING[lang] || NOTHING.en, request.id],
        { key: `group_request:${request.id}:${normEmail(to)}` }
      );
      if (await alsoEmail(api, to, alerted)) await emailAsked(api, to, group, name, alerted);
    } catch (e) {
      console.error("group_request", e?.message);
    }
  }));
}
async function emailAsked(api, to, group, name, alerted) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || await shouldSkipEmail(api, to, "transactional")) return;
  const { t, subjectLine, renderEmail } = emailKit(await emailLang(api, to));
  await sendGroupEmail(apiKey, to, subjectLine(t("{name} asked to join {groupName}", { name, groupName: group.name })), renderEmail({
    appUrl: APP_URL(),
    preheader: t("You can accept or decline on the group's page."),
    eyebrow: t("Your groups"),
    heading: t("{name} asked to join {groupName}", { name, groupName: group.name }),
    bodyHtml: paragraph(t("{name} asked to join {groupName}", { name: strong(name), groupName: esc(group.name) }) + ".") + paragraph(t("You can accept or decline on the group's page.")),
    cta: { label: t("Open the group"), url: `${APP_URL()}/groups/${group.id}` },
    footerNote: channelNote(t, alerted)
  }));
}
export {
  askToJoin,
  cleanWords
};
