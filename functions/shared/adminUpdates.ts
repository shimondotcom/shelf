// Dewey tells the admins on WhatsApp what's new on Shelf: people who joined, books added, borrow
// requests and new groups. The words are in server/agent/adminUpdates.js.
//
// On a quiet day each one is told within minutes, as one message for what happens close together,
// at most MOST_A_DAY of them. Whatever comes after that waits for one summary at 8 pm, and when
// Shelf is busy (BUSY) there is only the summary.
import { normEmail, publicName } from "./groups.ts";
import { dayIn } from "./nudges.ts";
import { waiting } from "./inviteOnly.ts";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const QUIET = 3 * MINUTE; // nothing else happened for this long
const LONGEST = 30 * MINUTE; // or the first thing has waited this long
export const MOST_A_DAY = 3;
export const BUSY = 3; // people a day who did something, on average over the last week
export const WEEK = 7 * DAY;

const time = (date) => new Date(date).getTime();
// The day something is told on: it ends at 8 pm, when the summary goes out.
const dayOf = (date, zone) => dayIn(zone, new Date(time(date) + 4 * HOUR));

// What people did, from the rows of the last week, without the admin's own. Hidden books are left
// out, and no book is named: whose shelf has what stays between them and their friends.
// -> [{ kind, at, email, name, title }], oldest first
export function happened({ users, books, requests, groups }, admin) {
  const self = normEmail(admin.email);
  return [
    ...users.filter((u) => !u.disabled).map((u) => ({ kind: waiting(u) ? "waitlist" : "joined", at: u.created_date, email: u.email, name: u.full_name })),
    ...books.filter((b) => !b.only_me).map((b) => ({ kind: "books", at: b.created_date, email: b.owner_email, name: b.owner_name })),
    // A request for the admin's own book has its own message.
    ...requests.filter((r) => normEmail(r.owner_email) !== self).map((r) => ({ kind: "asked", at: r.created_date, email: r.requester_email, name: r.requester_name, title: r.book_title || "" })),
    ...groups.map((g) => ({ kind: "group", at: g.created_date, email: g.owner_email, name: g.owner_name, title: g.name || "" })),
  ].map((e) => ({ ...e, email: normEmail(e.email) }))
    .filter((e) => e.email && e.email !== self)
    .sort((a, b) => time(a.at) - time(b.at));
}

export function isBusy(events, zone) {
  return new Set(events.map((e) => `${dayOf(e.at, zone)} ${e.email}`)).size >= BUSY * 7;
}

// What to send now: "now", "summary" or null. `fresh`: what the admin hasn't heard about, oldest
// first. `sent`: { day, count }, the messages sent right away on the last day there were any.
export function updateDue(fresh, { events, sent, zone, now = new Date() }) {
  if (!fresh.length) return null;
  const today = dayOf(now, zone);
  const first = fresh[0].at;
  if (dayOf(first, zone) < today) return "summary"; // 8 pm has passed since
  if (isBusy(events, zone) || (sent?.day === today && sent.count >= MOST_A_DAY)) return null;
  return now.getTime() - time(fresh.at(-1).at) >= QUIET || now.getTime() - time(first) >= LONGEST ? "now" : null;
}

export const sentAfter = (sent, zone, now = new Date()) => {
  const day = dayOf(now, zone);
  return { day, count: (sent?.day === day ? sent.count : 0) + 1 };
};

// One entry a person: { name, joined, waitlist, books, asked: [titles], groups: [names] }.
export function byPerson(events, nameOf = () => "") {
  const people = new Map();
  for (const e of events) {
    const p = people.get(e.email) || { name: publicName(nameOf(e.email) || e.name, ""), joined: false, waitlist: false, books: 0, asked: [], groups: [] };
    if (e.kind === "joined" || e.kind === "waitlist") p[e.kind] = true;
    else if (e.kind === "books") p.books++;
    else (e.kind === "asked" ? p.asked : p.groups).push(e.title);
    people.set(e.email, p);
  }
  return [...people.values()];
}

// Where an admin's updates stand, kept in notification_queue and not on the person, whose row
// Dewey's conversation also writes to: { until, sent, off, hinted }.
const CATEGORY = "admin_updates";
const idOf = (user) => `${CATEGORY}:${user.id}`;

export async function readState(entities, user) {
  const [row] = await entities.NotificationQueue.filter({ id: idOf(user) }, null, 1);
  return row?.payload || null;
}

export async function saveState(entities, user, payload) {
  const [row] = await entities.NotificationQueue.filter({ id: idOf(user) }, null, 1);
  if (row) return entities.NotificationQueue.update(row.id, { payload });
  return entities.NotificationQueue.create({
    id: idOf(user), category: CATEGORY, event_type: CATEGORY, status: "state", recipient_email: normEmail(user.email), payload,
  });
}
