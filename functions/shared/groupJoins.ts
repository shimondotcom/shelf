// Tells a group's admins that someone joined: inside Shelf at once, and on WhatsApp a little
// later, so that people who join close together make one message (sendGroupJoins).
import { normEmail, publicName } from "./groups.ts";

export const JOINED = "group_joined";
const MINUTE = 60 * 1000;
const QUIET = 10 * MINUTE; // nobody else joined for this long
const APART = 60 * MINUTE; // at most one message an hour about a group, however busy it is
const GIVE_UP = 24 * 60 * MINUTE;

// Call after someone became a member. `by`: the admin who let them in, who knows already.
// Never throws: they are in the group whether or not anyone hears about it.
export async function tellAdminsJoined(entities, { group, membership, name, by = "" }) {
  try {
    const skip = [normEmail(membership.user_email), normEmail(by)];
    const admins = (await entities.GroupMembership.filter({ group_id: group.id, role: "admin", status: "active" }))
      .filter((m) => !skip.includes(normEmail(m.user_email)));
    const how = membership.join_method === "whatsapp_link" ? " with the WhatsApp link" : "";
    await Promise.all(admins.flatMap((admin) => [
      entities.Notification.create({
        recipient_email: admin.user_email,
        type: "group_joined",
        title: "New group member",
        message: `${publicName(name, "Someone")} joined "${group.name}"${how}.`,
        read: false,
      }).catch((e) => console.error("group_joined notification", e.message)),
      // The id allows one per person, so leaving and joining again can't flood the admins.
      entities.NotificationQueue.create({
        id: `${JOINED}:${membership.id}:${admin.id}`,
        category: JOINED,
        event_type: JOINED,
        status: "pending",
        recipient_email: normEmail(admin.user_email),
        payload: { group_id: group.id, membership_id: membership.id },
      }).catch((e) => { if (!/duplicate key/i.test(e.message)) console.error("group_joined queue", e.message); }),
    ]));
  } catch (e) {
    console.error("tellAdminsJoined", e.message);
  }
}

const time = (date) => new Date(date).getTime();
const keyOf = (row) => `${row.payload.group_id} ${row.recipient_email}`;

// The messages to send now, each a list of queue rows for one admin and one group. `sent`: rows
// already sent in the last hour or more.
export function joinsDue(pending, sent, now = new Date()) {
  const messages = new Map();
  for (const row of pending) messages.set(keyOf(row), [...(messages.get(keyOf(row)) || []), row]);
  const recent = new Set(sent.filter((r) => now.getTime() - time(r.processed_at) < APART).map(keyOf));
  return [...messages].filter(([key, rows]) => {
    if (recent.has(key)) return false;
    const times = rows.map((r) => time(r.created_date));
    return now.getTime() - Math.max(...times) >= QUIET || now.getTime() - Math.min(...times) >= APART;
  }).map(([, rows]) => rows.sort((a, b) => time(a.created_date) - time(b.created_date)));
}

// Waited longer than the pauses above explain.
export const heldBack = (rows, now = new Date()) => now.getTime() - time(rows[0].created_date) > 2 * APART;
export const tooOld = (rows, now = new Date()) => now.getTime() - time(rows[0].created_date) > GIVE_UP;
