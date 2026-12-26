import { placesFor } from "./area.ts";
import { groupSharingOn, normEmail, publicName } from "./groups.ts";
import { shouldSkipEmail } from "./emailUnsubscribe.ts";

// "New books this week": what friends and groups added, told once a week, on WhatsApp or by
// email but never both (sendWeeklyDigest, and sendReadingWeek for those who get that).
//
// createBook queues a new_book_added event for each person who could borrow the book. What
// they hear about is checked again when it's sent: only books they can borrow then.
//
// Until NEW_BOOKS_ENABLED=true the digest is email only, about friends' books only.
export const newBooksOn = () => Deno.env.get("NEW_BOOKS_ENABLED") === "true";

// Everyone to tell about a book of this owner: friends, and members of the groups they share with.
export async function readersOf(entities, owner) {
  const email = normEmail(owner);
  const [connections, mine, [user]] = await Promise.all([
    entities.Connection.filter({ status: "accepted" }),
    entities.GroupMembership.filter({ user_email: email, status: "active" }),
    entities.User.filter({ email }, null, 1),
  ]);
  const friends = connections
    .filter((c) => [c.requester_email, c.recipient_email].some((e) => normEmail(e) === email))
    .map((c) => (normEmail(c.requester_email) === email ? c.recipient_email : c.requester_email));
  const groups = mine.map((m) => m.group_id);
  const members = groups.length && groupSharingOn(user)
    ? await entities.GroupMembership.filter({ group_id: { $in: groups }, status: "active" })
    : [];
  return [...new Set([...friends, ...members.map((m) => m.user_email)].map(normEmail))].filter((e) => e && e !== email);
}

export async function pendingNews(entities, query = {}) {
  return (await entities.NotificationQueue.filter({ ...query, status: "pending", category: "digestible" }))
    .filter((e) => e.event_type === "new_book_added");
}

export async function markTold(entities, events) {
  const processed_at = new Date().toISOString();
  for (const e of events) await entities.NotificationQueue.update(e.id, { status: "processed", processed_at });
}

// Looks up everything these events need at once. Returns booksFor(email): the new books that
// person can borrow right now (so not a friend's in another city), taking turns between owners so one big shelf doesn't hide the
// others -> [{ book_id, title, author, cover, owner, owner_email, source, group_id, group_name }]
export async function loadNews(entities, events) {
  const idsFor = new Map();
  for (const e of events) {
    const key = normEmail(e.recipient_email);
    if (!idsFor.has(key)) idsFor.set(key, new Set());
    idsFor.get(key).add(e.payload?.book_id);
  }
  const ids = [...new Set(events.map((e) => e.payload?.book_id).filter(Boolean))];
  const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));
  const [found, connections, memberships] = await Promise.all([
    Promise.all(chunks.map((chunk) => entities.Book.filter({ id: { $in: chunk }, status: "available" }, null, 5000))),
    entities.Connection.filter({ status: "accepted" }),
    entities.GroupMembership.filter({ status: "active" }),
  ]);
  const books = found.flat().sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  const emails = [...new Set(books.flatMap((b) => [b.owner_email, normEmail(b.owner_email)]))];
  const everyone = [...new Set([...emails, ...events.flatMap((e) => [e.recipient_email, normEmail(e.recipient_email)])])];
  const [users, libraries] = emails.length
    ? await Promise.all([entities.User.filter({ email: { $in: emails } }), entities.Library.filter({ owner_email: { $in: everyone } }, null, 5000)])
    : [[], []];
  const owners = new Map(users.map((u) => [normEmail(u.email), u]));

  const pair = (a, b) => [normEmail(a), normEmail(b)].sort().join(" ");
  const friends = new Set(connections.map((c) => pair(c.requester_email, c.recipient_email)));
  const groupsOf = (email) => memberships.filter((m) => normEmail(m.user_email) === email);

  return (recipient) => {
    const email = normEmail(recipient);
    const mine = groupsOf(email);
    const { places } = placesFor(libraries, email, [...owners.keys()].filter((e) => friends.has(pair(e, email))));
    const byOwner = new Map();
    for (const b of books) {
      const from = normEmail(b.owner_email);
      const user = owners.get(from);
      if (from === email || user?.disabled || !idsFor.get(email)?.has(b.id) || places.get(b.library_id)?.far) continue;
      const friend = friends.has(pair(from, email));
      const group = !friend && newBooksOn() && groupSharingOn(user) && mine.find((m) => groupsOf(from).some((o) => o.group_id === m.group_id));
      if (!friend && !group) continue;
      if (!byOwner.has(from)) byOwner.set(from, []);
      byOwner.get(from).push({
        book_id: b.id, title: b.title, author: b.author || "", cover: b.cover_image || "",
        owner: publicName(user?.full_name || b.owner_name, "A member"), owner_email: from,
        ...(friend ? { source: "friend" } : { source: "group", group_id: group.group_id, group_name: group.group_name }),
      });
    }
    const lists = [...byOwner.values()];
    return Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i]).filter(Boolean)).flat();
  };
}

// False for people who told Dewey to stop, or unsubscribed from emails like this one.
export const wantsNews = async (api, email, user = null) =>
  !user?.disabled && !user?.new_books_off && !(await shouldSkipEmail(api, email, "marketing"));
