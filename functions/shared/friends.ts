// Friend requests. Friends see each other's books, so being added needs a yes from the other
// person. Only a personal invite link (joinByCode in invites.ts) connects two people at once:
// its owner gave it out, and the other person chose to use it.
import { normEmail, personName } from "./groups.ts";
import { sendAlert } from "./whatsappAlerts.ts";

const same = (a, b) => !!a && normEmail(a) === normEmail(b);

const notify = (api, email, type, title, message) =>
  api.asServiceRole.entities.Notification.create({ recipient_email: email, type, title, message, read: false })
    .catch((e) => console.error(`${type} notification`, e.message));

export async function acceptFriend(api, connection, user) {
  const accepted = await api.asServiceRole.entities.Connection.update(connection.id, {
    status: "accepted",
    recipient_name: user.full_name || connection.recipient_name || "",
  });
  await notify(api, connection.requester_email, "friend_joined", "New friend on Shelf",
    `${personName(user.full_name, user.email)} accepted your friend request. You can now see each other's books.`);
  return accepted;
}

// The people someone is friends with now, as [{ id, email, asked }]: the id is the connection's, so
// the website can name a friend without knowing their address. asked: this person did the asking.
export async function friendsOf(api, email) {
  const all = await api.asServiceRole.entities.Connection.list("-created_date", 5000);
  const seen = new Set([normEmail(email)]);
  return all
    .filter((c) => c.status === "accepted" && (same(c.requester_email, email) || same(c.recipient_email, email)))
    .map((c) => ({ id: c.id, email: normEmail(same(c.requester_email, email) ? c.recipient_email : c.requester_email), asked: same(c.requester_email, email) }))
    .filter((f) => f.email && !seen.has(f.email) && seen.add(f.email));
}

// from and to: { email, full_name }. asked_by_email: the asker typed the address, so they may
// see it again while the request waits.
// -> { status: "accepted" | "requested" | "waiting", connection }
//    accepted: friends (already, or because the other person had asked them first)
//    waiting: asked before. Also after a no, so asking again can't pester anyone.
export async function requestFriend(api, from, to, { asked_by_email = false } = {}) {
  const { Connection } = api.asServiceRole.entities;
  const between = (await Connection.list("-created_date", 5000)).filter((c) =>
    (same(c.requester_email, from.email) && same(c.recipient_email, to.email)) ||
    (same(c.requester_email, to.email) && same(c.recipient_email, from.email)));

  const friends = between.find((c) => c.status === "accepted");
  if (friends) return { status: "accepted", already: true, connection: friends };
  const theirs = between.find((c) => c.status === "pending" && same(c.requester_email, to.email));
  if (theirs) return { status: "accepted", connection: await acceptFriend(api, theirs, from) };
  if (between.some((c) => same(c.requester_email, from.email))) return { status: "waiting" };

  // They asked once and this person said no. Asking them now is a new request.
  for (const c of between) await Connection.delete(c.id);
  const connection = await Connection.create({
    requester_email: from.email,
    requester_name: from.full_name || "",
    recipient_email: to.email,
    recipient_name: to.full_name || "",
    status: "pending",
    asked_by_email,
  });
  const name = personName(from.full_name, from.email);
  await notify(api, normEmail(to.email), "friend_request", "New friend request", `${name} wants to be your friend on Shelf.`);
  // Once per pair, so cancelling and asking again can't flood them.
  await sendAlert(api, to.email, "friend_request", [name, connection.id], { key: `friend_request:${normEmail(from.email)}:${normEmail(to.email)}` });
  return { status: "requested", connection };
}
