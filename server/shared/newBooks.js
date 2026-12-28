import { placesFor } from "./area.js";
import { groupSharingOn, normEmail, publicName } from "./groups.js";
import { shouldSkipEmail } from "./emailUnsubscribe.js";
import { alertContact } from "./whatsappAlerts.js";
const newBooksOn = () => Deno.env.get("NEW_BOOKS_ENABLED") === "true";
async function readersOf(entities, owner) {
  const email = normEmail(owner);
  const [connections, mine, [user]] = await Promise.all([
    entities.Connection.filter({ status: "accepted" }),
    entities.GroupMembership.filter({ user_email: email, status: "active" }),
    entities.User.filter({ email }, null, 1)
  ]);
  const friends = connections.filter((c) => [c.requester_email, c.recipient_email].some((e) => normEmail(e) === email)).map((c) => normEmail(c.requester_email) === email ? c.recipient_email : c.requester_email);
  const groups = mine.map((m) => m.group_id);
  const members = groups.length && groupSharingOn(user) ? await entities.GroupMembership.filter({ group_id: { $in: groups }, status: "active" }) : [];
  return [...new Set([...friends, ...members.map((m) => m.user_email)].map(normEmail))].filter((e) => e && e !== email);
}
async function pendingNews(entities, query = {}) {
  return (await entities.NotificationQueue.filter({ ...query, status: "pending", category: "digestible" })).filter((e) => e.event_type === "new_book_added");
}
async function markTold(entities, events) {
  const processed_at = (/* @__PURE__ */ new Date()).toISOString();
  for (const e of events) await entities.NotificationQueue.update(e.id, { status: "processed", processed_at });
}
async function loadNews(entities, events) {
  const idsFor = /* @__PURE__ */ new Map();
  for (const e of events) {
    const key = normEmail(e.recipient_email);
    if (!idsFor.has(key)) idsFor.set(key, /* @__PURE__ */ new Set());
    idsFor.get(key).add(e.payload?.book_id);
  }
  const ids = [...new Set(events.map((e) => e.payload?.book_id).filter(Boolean))];
  const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));
  const [found, connections, memberships] = await Promise.all([
    Promise.all(chunks.map((chunk) => entities.Book.filter({ id: { $in: chunk }, status: "available" }, null, 5e3))),
    entities.Connection.filter({ status: "accepted" }),
    entities.GroupMembership.filter({ status: "active" })
  ]);
  const books = found.flat().sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  const emails = [...new Set(books.flatMap((b) => [b.owner_email, normEmail(b.owner_email)]))];
  const everyone = [.../* @__PURE__ */ new Set([...emails, ...events.flatMap((e) => [e.recipient_email, normEmail(e.recipient_email)])])];
  const [users, libraries] = emails.length ? await Promise.all([entities.User.filter({ email: { $in: emails } }), entities.Library.filter({ owner_email: { $in: everyone } }, null, 5e3)]) : [[], []];
  const owners = new Map(users.map((u) => [normEmail(u.email), u]));
  const pair = (a, b) => [normEmail(a), normEmail(b)].sort().join(" ");
  const friends = new Set(connections.map((c) => pair(c.requester_email, c.recipient_email)));
  const groupsOf = (email) => memberships.filter((m) => normEmail(m.user_email) === email);
  return (recipient) => {
    const email = normEmail(recipient);
    const mine = groupsOf(email);
    const { places } = placesFor(libraries, email, [...owners.keys()].filter((e) => friends.has(pair(e, email))));
    const byOwner = /* @__PURE__ */ new Map();
    for (const b of books) {
      const from = normEmail(b.owner_email);
      const user = owners.get(from);
      if (from === email || user?.disabled || !idsFor.get(email)?.has(b.id) || places.get(b.library_id)?.far) continue;
      const friend = friends.has(pair(from, email));
      const group = !friend && newBooksOn() && groupSharingOn(user) && mine.find((m) => groupsOf(from).some((o) => o.group_id === m.group_id));
      if (!friend && !group) continue;
      if (!byOwner.has(from)) byOwner.set(from, []);
      byOwner.get(from).push({
        book_id: b.id,
        title: b.title,
        author: b.author || "",
        cover: b.cover_image || "",
        owner: publicName(user?.full_name || b.owner_name, "A member"),
        owner_email: from,
        ...friend ? { source: "friend" } : { source: "group", group_id: group.group_id, group_name: group.group_name }
      });
    }
    const lists = [...byOwner.values()];
    return Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i]).filter(Boolean)).flat();
  };
}
const wantsNews = async (api, email, user = null) => !user?.disabled && !user?.new_books_off && !await shouldSkipEmail(api, email, "marketing");
const MISSED_FOR = 7 * 24 * 60 * 60 * 1e3;
const rememberMissed = (entities, user, books) => entities.User.update(user.id, { books_missed: { at: (/* @__PURE__ */ new Date()).toISOString(), ids: books.slice(0, 50).map((b) => b.book_id) } });
const forgetMissed = (entities, user) => entities.User.update(user.id, { books_missed: null });
async function missedNews(api, user, now = Date.now()) {
  const { entities } = api.asServiceRole;
  if (!user.books_missed || !newBooksOn()) return null;
  const fresh = await entities.User.get(user.id);
  const { at, ids } = fresh?.books_missed || {};
  if (!ids?.length || now - new Date(at).getTime() > MISSED_FOR) return null;
  if (!await wantsNews(api, fresh.email, fresh) || !await alertContact(api, fresh.email)) return null;
  const events = ids.map((book_id) => ({ recipient_email: fresh.email, payload: { book_id } }));
  const books = (await loadNews(entities, events))(fresh.email);
  return books.length ? books : null;
}
export {
  forgetMissed,
  loadNews,
  markTold,
  missedNews,
  newBooksOn,
  pendingNews,
  readersOf,
  rememberMissed,
  wantsNews
};
