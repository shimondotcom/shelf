import { findArea, metersApart, ownPlace } from "./area.ts";
import { paragraph, strong, esc } from "./emailLayout.ts";
import { emailKit, emailLang } from "./emailLanguage.ts";
import { shouldSkipEmail } from "./emailUnsubscribe.ts";
import { groupSharedBooks, normEmail, sendGroupEmail } from "./groups.ts";
import { groupInvite, joinByCode } from "./invites.ts";
import { alertDate, alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.ts";

// Public groups (Shimon, December 2026). A group is private unless one of its admins makes it
// public: then anyone on Shelf can find it, on the Groups page or through Dewey, and join at once.
// It's also what Dewey offers people who don't know anybody on Shelf yet.
//
// A public group has `city` ({ name, lat, lng, from }, the city's centre) in lending_groups.extra.
// Before joining, people see its name, photo, description and city and how many members and books
// it has, never who is in it. Private groups are never listed, not even by name.
//
// It opens at once, and its members aren't messaged about it (Shimon, 29 December 2026: Shelf is
// brand new; later telling them makes sense). Telling them first (tellPublic), and opening `NOTICE`
// later (`from`) so they can leave, needs Shimon's yes, PUBLIC_GROUP_NOTICE=true, and the Privacy
// page, the group's page and Dewey saying so again. Turning the group's link off closes it as well.

const AROUND = 20000; // metres, so that Ramat Gan counts as Tel Aviv, and Jerusalem doesn't
const DAY = 24 * 60 * 60 * 1000;
const NOTICE = 3 * DAY;
const tellsMembers = () => Deno.env.get("PUBLIC_GROUP_NOTICE") === "true";
const TOLD = 30 * DAY; // turning it on and off doesn't tell everyone each time
const MOST = 50;
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");

export const isOpen = (group, now = Date.now()) =>
  !!group?.city && !!group.join_link_active && (!group.city.from || new Date(group.city.from).getTime() <= now);

// "Baka, Jerusalem" is in Jerusalem, "Park Slope, Brooklyn, NY" in "Brooklyn, NY".
export function cityOf(area) {
  const parts = String(area || "").split(", ");
  const state = parts.length > 1 && /^[A-Z]{2,3}$/.test(parts.at(-1)) ? parts.pop() : "";
  return [parts.at(-1), state].filter(Boolean).join(", ");
}

const placeOf = async (entities, user) =>
  ownPlace(await entities.Library.filter({ owner_email: { $in: [...new Set([user.email, normEmail(user.email)])] } }));

// What someone who isn't in it may know about a public group.
async function describe(entities, group, email, joined) {
  const [members, books] = await Promise.all([
    entities.GroupMembership.filter({ group_id: group.id, status: "active" }),
    groupSharedBooks({ asServiceRole: { entities } }, group.id),
  ]);
  return {
    id: group.id, name: group.name, description: group.description || "", photo_url: group.photo_url || null,
    city: group.city.name, joined, members: members.length,
    books: books.filter((b) => b.status === "available" && normEmail(b.owner_email) !== email).length,
  };
}

// All of them, nearest first, for the Groups page and Dewey.
export async function publicGroups(entities, user) {
  const email = normEmail(user.email);
  const [place, all, mine] = await Promise.all([
    placeOf(entities, user),
    entities.LendingGroup.filter({ city: { $ne: null } }),
    entities.GroupMembership.filter({ user_email: email }),
  ]);
  const statusIn = (g) => mine.find((m) => m.group_id === g.id)?.status;
  const away = (g) => (place ? metersApart(place, g.city) : 0);
  const listed = all
    // An admin took them out: they aren't asked back in.
    .filter((g) => isOpen(g) && statusIn(g) !== "removed")
    .sort((a, b) => away(a) - away(b) || a.name.localeCompare(b.name)).slice(0, MOST);
  return Promise.all(listed.map((g) => describe(entities, g, email, statusIn(g) === "active")));
}

// The public group closest to where someone is.
// -> { area: "" } when they haven't said where they are | { area, city, lat, lng, group: null or as in describe }
export async function cityGroupFor(entities, user) {
  const place = await placeOf(entities, user);
  if (!place) return { area: "" };
  const email = normEmail(user.email);
  const [all, mine] = await Promise.all([
    entities.LendingGroup.filter({ city: { $ne: null } }),
    entities.GroupMembership.filter({ user_email: email }),
  ]);
  const statusIn = (g) => mine.find((m) => m.group_id === g.id)?.status;
  const [group] = all
    .filter((g) => isOpen(g) && statusIn(g) !== "removed" && metersApart(place, g.city) <= AROUND)
    .sort((a, b) => metersApart(place, a.city) - metersApart(place, b.city));
  return {
    area: place.address, city: cityOf(place.address), lat: place.lat, lng: place.lng,
    group: group ? await describe(entities, group, email, statusIn(group) === "active") : null,
  };
}

// The code of a public group someone said yes to, for joinByCode. null when it isn't open.
export async function publicGroupCode(entities, id) {
  const group = await entities.LendingGroup.get(id).catch(() => null);
  if (!isOpen(group)) return null;
  return (await groupInvite(entities, group)).url.split("/").pop();
}

// -> what joinByCode returns, or { kind: "closed" }
export async function joinPublicGroup(entities, user, id) {
  const code = await publicGroupCode(entities, id);
  return code ? joinByCode(entities, user, code) : { kind: "closed" };
}

// Makes a group public or private. The caller has checked that `admin` may.
// place: the city, as typed, or null for private.
// -> { city: null } | { city: { name, from }, waits: true when it opens later } | { error: "not_found" }
export async function setPublic(api, group, admin, place, lang = "en", now = Date.now()) {
  const { entities } = api.asServiceRole;
  if (!place) {
    await entities.LendingGroup.update(group.id, { city: null });
    return { city: null };
  }
  const found = await findArea({ place }, lang);
  if (!found) return { error: "not_found" };
  const name = cityOf(found.name);
  // The city's centre, never that of the neighborhood they typed. Another town may have the same name.
  const centre = name === found.name ? found : await findArea({ place: name }, lang);
  const at = centre && metersApart(centre, found) <= 2 * AROUND ? centre : null;
  if (!at) return { error: "not_found" };
  if (group.city) {
    const city = { ...group.city, name, lat: at.lat, lng: at.lng };
    await entities.LendingGroup.update(group.id, { city });
    return { city, waits: !isOpen({ ...group, city }, now) };
  }
  const others = (await entities.GroupMembership.filter({ group_id: group.id, status: "active" }))
    .filter((m) => normEmail(m.user_email) !== normEmail(admin.email));
  const waits = tellsMembers() && others.length > 0;
  const from = new Date(waits ? now + NOTICE : now).toISOString();
  const city = { name, lat: at.lat, lng: at.lng, from };
  await entities.LendingGroup.update(group.id, { city });
  for (const m of waits ? others : []) {
    if (m.public_told && now - new Date(m.public_told).getTime() < TOLD) continue;
    await tellPublic(api, m, { ...group, city }).catch((e) => console.error("group_public", e?.message));
    await entities.GroupMembership.update(m.id, { public_told: new Date(now).toISOString() });
  }
  return { city, waits };
}

// More books is the good news, and it comes first. Their name and books will also be seen by
// people they didn't expect, so every version says so, from when, and how to leave.
async function tellPublic(api, membership, group) {
  const to = membership.user_email;
  await api.asServiceRole.entities.Notification.create({
    recipient_email: to,
    type: "group_public",
    title: "Your group is becoming public",
    message: `More readers, more books: in 3 days, anyone around ${group.city.name} can find and join ${group.name}. Members see each other's names and books.`,
    group_id: group.id,
    read: false,
  }).catch((e) => console.error("group_public notification", e.message));
  const key = `group_public:${membership.id}:${group.city.from}`;
  // The plain one reaches people the cheerful one can't: before Meta approves it, and US numbers if it's marketing.
  const alerted = await sendAlert(api, to, "group_public_books", (lang) => [group.name, group.city.name, alertDate(group.city.from, lang)], { key })
    || await sendAlert(api, to, "group_public", [group.name, group.city.name, membership.id], { key });
  if (!(await alsoEmail(api, to, alerted))) return;
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || (await shouldSkipEmail(api, to, "transactional"))) return;
  const { t, subjectLine, renderEmail } = emailKit(await emailLang(api, to));
  const names = { groupName: group.name, city: group.city.name };
  await sendGroupEmail(apiKey, to, subjectLine(t("{groupName} is opening up to more readers", names)), renderEmail({
    appUrl: APP_URL(),
    preheader: t("More readers, more books to borrow."),
    eyebrow: t("Your groups"),
    heading: t("{groupName} is opening up to more readers", names),
    bodyHtml:
      paragraph(t("More readers, more books to borrow.")) +
      paragraph(t("From 3 days from now, anyone around {city} can find {groupName} on Shelf and join it.", { groupName: strong(group.name), city: esc(group.city.name) })) +
      paragraph(t("Like everyone in the group, they'll see your name and the books you lend, never your email address or phone number.")),
    cta: { label: t("Open the group"), url: `${APP_URL()}/groups/${group.id}` },
    afterCtaHtml: paragraph(t("Don't want to be in it? You can leave at any time under Members on the group's page."), { muted: true, small: true, margin: "16px 0 0" }),
    footerNote: channelNote(t, alerted),
  }));
}
