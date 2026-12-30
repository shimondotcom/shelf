import { placesFor } from "./area.ts";
import { closedGroups } from "./groupGoal.ts";
import { groupSharingOn, normEmail, publicName } from "./groups.ts";
import { allPartners, household, shelfName, withPartners } from "./household.ts";
import { shouldSkipEmail } from "./emailUnsubscribe.ts";
import { alertContact } from "./whatsappAlerts.ts";

// "New books this week": what friends and groups added, told once a week, on WhatsApp or by
// email but never both (sendWeeklyDigest, and sendReadingWeek for those who get that).
//
// createBook queues a new_book_added event for each person who could borrow the book. What
// they hear about is checked again when it's sent: only books they can borrow then.
//
// Until NEW_BOOKS_ENABLED=true the digest is email only, about friends' books only.
export const newBooksOn = () => Deno.env.get("NEW_BOOKS_ENABLED") === "true";

// Everyone to tell about a book of this owner: friends, and members of the groups they share with,
// theirs and those of whoever they share a shelf with.
export async function readersOf(entities, owner) {
  const emails = await household(entities, owner);
  const [connections, mine, users] = await Promise.all([
    entities.Connection.filter({ status: "accepted" }),
    entities.GroupMembership.filter({ user_email: { $in: emails }, status: "active" }),
    entities.User.filter({ email: { $in: emails } }, null, 2),
  ]);
  const friends = connections
    .filter((c) => [c.requester_email, c.recipient_email].some((e) => emails.includes(normEmail(e))))
    .flatMap((c) => [c.requester_email, c.recipient_email]);
  const sharing = new Set(users.filter(groupSharingOn).map((u) => normEmail(u.email)));
  const groups = [...new Set(mine.filter((m) => sharing.has(normEmail(m.user_email))).map((m) => m.group_id))];
  const members = groups.length && sharing.has(emails[0])
    ? await entities.GroupMembership.filter({ group_id: { $in: groups }, status: "active" })
    : [];
  return [...new Set([...friends, ...members.map((m) => m.user_email)].map(normEmail))].filter((e) => e && !emails.includes(e));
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
// person can borrow right now (so not from a friend too far away), taking turns between owners so one big shelf doesn't hide the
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
  const [found, connections, everyMembership, partners, closed] = await Promise.all([
    Promise.all(chunks.map((chunk) => entities.Book.filter({ id: { $in: chunk }, status: "available" }, null, 5000))),
    entities.Connection.filter({ status: "accepted" }),
    entities.GroupMembership.filter({ status: "active" }),
    allPartners(entities),
    closedGroups(entities),
  ]);
  const memberships = everyMembership.filter((m) => !closed.has(m.group_id)); // nobody can borrow there yet
  const books = found.flat().sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  const emails = [...new Set([...books.map((b) => b.owner_email), ...withPartners(partners, books.map((b) => b.owner_email))])];
  const everyone = [...new Set([...emails, ...events.flatMap((e) => [e.recipient_email, normEmail(e.recipient_email)])])];
  const [users, libraries] = emails.length
    ? await Promise.all([entities.User.filter({ email: { $in: emails } }), entities.Library.filter({ owner_email: { $in: everyone } }, null, 5000)])
    : [[], []];
  const owners = new Map(users.map((u) => [normEmail(u.email), u]));

  const pair = (a, b) => [normEmail(a), normEmail(b)].sort().join(" ");
  const friends = new Set(connections.map((c) => pair(c.requester_email, c.recipient_email)));
  const groupsOf = (email) => memberships.filter((m) => normEmail(m.user_email) === email);
  // A shared shelf is a friend's when either of the two is a friend.
  const friendly = (owner, email) => [owner, partners.get(owner)].some((e) => e && friends.has(pair(e, email)));

  return (recipient) => {
    const email = normEmail(recipient);
    const mine = groupsOf(email);
    const { places } = placesFor(libraries, email, [...owners.keys()].filter((e) => friendly(e, email)));
    const byOwner = new Map();
    for (const b of books) {
      const from = normEmail(b.owner_email);
      const user = owners.get(from);
      if (withPartners(partners, [email]).includes(from) || user?.disabled || !idsFor.get(email)?.has(b.id) || places.get(b.library_id)?.far) continue;
      const friend = friendly(from, email);
      const group = !friend && newBooksOn() && groupSharingOn(user) && mine.find((m) => [from, partners.get(from)]
        .some((e) => e && groupSharingOn(owners.get(e)) && groupsOf(e).some((o) => o.group_id === m.group_id)));
      if (!friend && !group) continue;
      const shelf = [from, partners.get(from) || ""].sort()[partners.has(from) ? 0 : 1];
      if (!byOwner.has(shelf)) byOwner.set(shelf, []);
      byOwner.get(shelf).push({
        book_id: b.id, title: b.title, author: b.author || "", cover: b.cover_image || "",
        owner: shelfName(partners, (e) => owners.get(e)?.full_name, from) || publicName(b.owner_name, "A member"), owner_email: from,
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

// Someone WhatsApp couldn't bring the weekly message to (a US number, where Meta doesn't deliver
// marketing) and who has no email on Shelf: Dewey tells them in his next answer, once
// (Shimon, December 2026). Kept on the user as books_missed until then, a week at most.
const MISSED_FOR = 7 * 24 * 60 * 60 * 1000;

export const rememberMissed = (entities, user, books) =>
  entities.User.update(user.id, { books_missed: { at: new Date().toISOString(), ids: books.slice(0, 50).map((b) => b.book_id) } });

export const forgetMissed = (entities, user) => entities.User.update(user.id, { books_missed: null });

// The books they can still borrow, or null when there's nothing to tell. Read again here,
// because an answer a moment ago may have told them.
export async function missedNews(api, user, now = Date.now()) {
  const { entities } = api.asServiceRole;
  if (!user.books_missed || !newBooksOn()) return null;
  const fresh = await entities.User.get(user.id);
  const { at, ids } = fresh?.books_missed || {};
  if (!ids?.length || now - new Date(at).getTime() > MISSED_FOR) return null;
  if (!(await wantsNews(api, fresh.email, fresh)) || !(await alertContact(api, fresh.email))) return null;
  const events = ids.map((book_id) => ({ recipient_email: fresh.email, payload: { book_id } }));
  const books = (await loadNews(entities, events))(fresh.email);
  return books.length ? books : null;
}
