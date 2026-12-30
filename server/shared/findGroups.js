import { findArea, metersApart, ownPlace, FAR_KM } from "./area.js";
import { paragraph, strong, esc } from "./emailLayout.js";
import { emailKit, emailLang } from "./emailLanguage.js";
import { shouldSkipEmail } from "./emailUnsubscribe.js";
import { activeMembership, groupSharedBooks, normEmail, publicEmail, publicName, sendGroupEmail } from "./groups.js";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.js";
const DAY = 24 * 60 * 60 * 1e3;
const AFTER_NO = 30 * DAY;
const DAILY = 5;
const MOST = 50;
const WORDS = 300;
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");
function cityOf(area) {
  const parts = String(area || "").split(", ");
  const state = parts.length > 1 && /^[A-Z]{2,3}$/.test(parts.at(-1)) ? parts.pop() : "";
  return [parts.at(-1), state].filter(Boolean).join(", ");
}
const cleanWords = (words) => String(words || "").replace(/\S*(?:https?:|www\.)\S*|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|co|il|is|me|ru|info|biz|xyz|link|ly)\b\S*/gi, "").replace(/\s+/g, " ").trim().slice(0, WORDS);
const time = (date) => new Date(date || 0).getTime();
const stillAsked = (r, now) => r.status === "pending" || r.status === "declined" && now - time(r.decided_at) < AFTER_NO;
async function groupsToFind(entities, user, now = Date.now()) {
  const email = normEmail(user.email);
  const [homes, all, mine, requests] = await Promise.all([
    entities.Library.filter({ owner_email: { $in: [.../* @__PURE__ */ new Set([user.email, email])] } }),
    entities.LendingGroup.filter({ city: { $ne: null } }),
    entities.GroupMembership.filter({ user_email: email }),
    entities.GroupJoinRequest.filter({ requester_email: email })
  ]);
  const place = ownPlace(homes);
  const away = (g) => place ? metersApart(place, g.city) : 0;
  const not = new Set(mine.filter((m) => ["active", "removed"].includes(m.status)).map((m) => m.group_id));
  const groups = all.filter((g) => g.city && !not.has(g.id) && away(g) <= FAR_KM * 1e3).sort((a, b) => away(a) - away(b) || a.name.localeCompare(b.name)).slice(0, MOST);
  return Promise.all(groups.map(async (g) => {
    const [members, books] = await Promise.all([
      entities.GroupMembership.filter({ group_id: g.id, status: "active" }),
      groupSharedBooks({ asServiceRole: { entities } }, g.id, { evenClosed: true })
    ]);
    return {
      id: g.id,
      name: g.name,
      photo_url: g.photo_url || null,
      city: g.city.name,
      members: members.length,
      books: books.filter((b) => b.status === "available").length,
      asked: requests.some((r) => r.group_id === g.id && stillAsked(r, now))
    };
  }));
}
async function askToJoin(api, user, group, words, { found = false, now = Date.now() } = {}) {
  const { entities } = api.asServiceRole;
  const email = normEmail(user.email);
  if (await activeMembership(api, group.id, email)) return { status: "member" };
  const requests = await entities.GroupJoinRequest.filter({ requester_email: email });
  if (requests.some((r) => r.group_id === group.id && stillAsked(r, now))) return { status: "pending" };
  if (found) {
    const before = await entities.GroupMembership.filter({ group_id: group.id, user_email: email });
    if (!group.city || before.some((m) => m.status === "removed")) return { status: "closed" };
  }
  const message = cleanWords(words);
  if (found && !message) return { status: "no_words" };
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
async function setFindable(entities, group, place, lang = "en") {
  if (!place) {
    await entities.LendingGroup.update(group.id, { city: null });
    return { city: "" };
  }
  const found = await findArea({ place }, lang);
  if (!found) return { error: "not_found" };
  const name = cityOf(found.name);
  const at = name === found.name ? found : await findArea({ place: name }, lang);
  if (!at || metersApart(at, found) > 4e4) return { error: "not_found" };
  await entities.LendingGroup.update(group.id, { city: { name, lat: at.lat, lng: at.lng } });
  return { city: name };
}
export {
  askToJoin,
  cityOf,
  cleanWords,
  groupsToFind,
  setFindable
};
