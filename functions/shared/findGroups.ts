import { findArea, metersApart, ownPlace, FAR_KM } from "./area.ts";
import { paragraph, strong, esc } from "./emailLayout.ts";
import { emailKit, emailLang } from "./emailLanguage.ts";
import { shouldSkipEmail } from "./emailUnsubscribe.ts";
import { activeMembership, groupSharedBooks, normEmail, publicEmail, publicName, sendGroupEmail } from "./groups.ts";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.ts";

// Groups people can find, and asking to join one (Shimon, 29 December 2026). A group is hidden
// unless one of its admins lets people find it. Then anyone on Shelf sees its name, photo and city
// and how many members and books it has, never who is in it or which books, and can ask to join
// with a line about themselves. An admin says yes or no. An invite link from a member still lets
// people in at once.
//
// A group people can find has `city` ({ name, lat, lng }, the city's centre) in
// lending_groups.extra. Its members aren't messaged about it; the group's page says so.

const DAY = 24 * 60 * 60 * 1000;
const AFTER_NO = 30 * DAY; // before the admins hear from the same person again
const DAILY = 5; // groups one person can ask in a day
const MOST = 50;
const WORDS = 300;
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");

// "Baka, Jerusalem" is in Jerusalem, "Park Slope, Brooklyn, NY" in "Brooklyn, NY".
export function cityOf(area) {
  const parts = String(area || "").split(", ");
  const state = parts.length > 1 && /^[A-Z]{2,3}$/.test(parts.at(-1)) ? parts.pop() : "";
  return [parts.at(-1), state].filter(Boolean).join(", ");
}

// A line about themselves, sent to people they don't know: no links.
export const cleanWords = (words) => String(words || "")
  .replace(/\S*(?:https?:|www\.)\S*|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|co|il|is|me|ru|info|biz|xyz|link|ly)\b\S*/gi, "")
  .replace(/\s+/g, " ").trim().slice(0, WORDS);

const time = (date) => new Date(date || 0).getTime();
const stillAsked = (r, now) => r.status === "pending" || (r.status === "declined" && now - time(r.decided_at) < AFTER_NO);

// The groups someone isn't in and can ask to join, nearest first.
// asked: they did already. It stays after a no, so nobody is told about that here.
export async function groupsToFind(entities, user, now = Date.now()) {
  const email = normEmail(user.email);
  const [homes, all, mine, requests] = await Promise.all([
    entities.Library.filter({ owner_email: { $in: [...new Set([user.email, email])] } }),
    entities.LendingGroup.filter({ city: { $ne: null } }),
    entities.GroupMembership.filter({ user_email: email }),
    entities.GroupJoinRequest.filter({ requester_email: email }),
  ]);
  const place = ownPlace(homes);
  const away = (g) => (place ? metersApart(place, g.city) : 0);
  // Members are in already, and whoever an admin removed isn't asked back in.
  const not = new Set(mine.filter((m) => ["active", "removed"].includes(m.status)).map((m) => m.group_id));
  const groups = all.filter((g) => g.city && !not.has(g.id) && away(g) <= FAR_KM * 1000)
    .sort((a, b) => away(a) - away(b) || a.name.localeCompare(b.name)).slice(0, MOST);
  return Promise.all(groups.map(async (g) => {
    const [members, books] = await Promise.all([
      entities.GroupMembership.filter({ group_id: g.id, status: "active" }),
      groupSharedBooks({ asServiceRole: { entities } }, g.id, { evenClosed: true }),
    ]);
    return {
      id: g.id, name: g.name, photo_url: g.photo_url || null, city: g.city.name, members: members.length,
      books: books.filter((b) => b.status === "available").length,
      asked: requests.some((r) => r.group_id === g.id && stillAsked(r, now)),
    };
  }));
}

// Someone asks to join, from the group's web link or because they found it (`found`).
// -> { status: "member" | "pending" | "closed" | "too_many" | "no_words" }
export async function askToJoin(api, user, group, words, { found = false, now = Date.now() } = {}) {
  const { entities } = api.asServiceRole;
  const email = normEmail(user.email);
  if (await activeMembership(api, group.id, email)) return { status: "member" };
  const requests = await entities.GroupJoinRequest.filter({ requester_email: email });
  // After a no this looks the same to them, and the admins don't hear about it again.
  if (requests.some((r) => r.group_id === group.id && stillAsked(r, now))) return { status: "pending" };
  if (found) {
    const before = await entities.GroupMembership.filter({ group_id: group.id, user_email: email });
    if (!group.city || before.some((m) => m.status === "removed")) return { status: "closed" };
  }
  const message = cleanWords(words);
  if (found && !message) return { status: "no_words" };
  if (requests.filter((r) => now - time(r.created_date) < DAY).length >= DAILY) return { status: "too_many" };
  const request = await entities.GroupJoinRequest.create({
    group_id: group.id, group_name: group.name, requester_email: email,
    requester_name: user.full_name || publicEmail(email), message, status: "pending",
  });
  await tellAdminsAsked(api, group, request);
  return { status: "pending" };
}

const NOTHING = { en: "(no message)", he: "(בלי הודעה)" };

// The email says only that someone asked: what they wrote is on the group's page.
async function tellAdminsAsked(api, group, request) {
  const { entities } = api.asServiceRole;
  const name = publicName(request.requester_name, "Someone");
  const admins = await entities.GroupMembership.filter({ group_id: group.id, role: "admin", status: "active" });
  await Promise.all(admins.map(async ({ user_email: to }) => {
    try {
      await entities.Notification.create({
        recipient_email: to, type: "group_request", title: "Someone wants to join your group",
        message: `${name} asked to join ${group.name}.`, group_id: group.id, read: false,
      });
      const alerted = await sendAlert(api, to, "group_request",
        (lang) => [name, group.name, request.message || NOTHING[lang] || NOTHING.en, request.id], { key: `group_request:${request.id}:${normEmail(to)}` });
      if (await alsoEmail(api, to, alerted)) await emailAsked(api, to, group, name, alerted);
    } catch (e) {
      console.error("group_request", e?.message);
    }
  }));
}

async function emailAsked(api, to, group, name, alerted) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || (await shouldSkipEmail(api, to, "transactional"))) return;
  const { t, subjectLine, renderEmail } = emailKit(await emailLang(api, to));
  await sendGroupEmail(apiKey, to, subjectLine(t("{name} asked to join {groupName}", { name, groupName: group.name })), renderEmail({
    appUrl: APP_URL(),
    preheader: t("You can accept or decline on the group's page."),
    eyebrow: t("Your groups"),
    heading: t("{name} asked to join {groupName}", { name, groupName: group.name }),
    bodyHtml: paragraph(t("{name} asked to join {groupName}", { name: strong(name), groupName: esc(group.name) }) + ".")
      + paragraph(t("You can accept or decline on the group's page.")),
    cta: { label: t("Open the group"), url: `${APP_URL()}/groups/${group.id}` },
    footerNote: channelNote(t, alerted),
  }));
}

// Lets people find a group around `place`, a city as typed, or hides it again (null). The caller
// has checked that it's an admin who asks. -> { city: name or "" } | { error: "not_found" }
export async function setFindable(entities, group, place, lang = "en") {
  if (!place) {
    await entities.LendingGroup.update(group.id, { city: null });
    return { city: "" };
  }
  const found = await findArea({ place }, lang);
  if (!found) return { error: "not_found" };
  const name = cityOf(found.name);
  // The city's centre, never that of the neighborhood they typed. Another town may have the same name.
  const at = name === found.name ? found : await findArea({ place: name }, lang);
  if (!at || metersApart(at, found) > 40000) return { error: "not_found" };
  await entities.LendingGroup.update(group.id, { city: { name, lat: at.lat, lng: at.lng } });
  return { city: name };
}
