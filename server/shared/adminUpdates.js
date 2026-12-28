import { normEmail, publicName } from "./groups.js";
import { dayIn, minutesIn } from "./nudges.js";
import { isShabbat } from "./shabbat.js";
import { waiting } from "./inviteOnly.js";
const MINUTE = 60 * 1e3;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const QUIET = 3 * MINUTE;
const LONGEST = 30 * MINUTE;
const MOST_A_DAY = 10;
const BUSY_PEOPLE = 10;
const BUSY_DAYS = 4;
const WEEK = 7 * DAY;
const time = (date) => new Date(date).getTime();
const dayOf = (date, zone) => dayIn(zone, new Date(time(date) + 4 * HOUR));
const canTell = (places, zone, now = /* @__PURE__ */ new Date()) => {
  const hour = minutesIn(zone, now) / 60;
  return hour >= 7 && hour < 23 && !isShabbat(places, now);
};
function happened({ users, books, requests, groups }, admin) {
  const self = normEmail(admin.email);
  return [
    ...users.filter((u) => !u.disabled).map((u) => ({ kind: waiting(u) ? "waitlist" : "joined", at: u.created_date, email: u.email, name: u.full_name })),
    ...books.filter((b) => !b.only_me).map((b) => ({ kind: "books", at: b.created_date, email: b.owner_email, name: b.owner_name })),
    // A request for the admin's own book has its own message.
    ...requests.filter((r) => normEmail(r.owner_email) !== self).map((r) => ({ kind: "asked", at: r.created_date, email: r.requester_email, name: r.requester_name, title: r.book_title || "" })),
    ...groups.map((g) => ({ kind: "group", at: g.created_date, email: g.owner_email, name: g.owner_name, title: g.name || "" }))
  ].map((e) => ({ ...e, email: normEmail(e.email) })).filter((e) => e.email && e.email !== self).sort((a, b) => time(a.at) - time(b.at));
}
function isBusy(events, zone) {
  const days = /* @__PURE__ */ new Map();
  for (const e of events) {
    const day = dayOf(e.at, zone);
    days.set(day, (days.get(day) || /* @__PURE__ */ new Set()).add(e.email));
  }
  return [...days.values()].filter((people) => people.size >= BUSY_PEOPLE).length >= BUSY_DAYS;
}
function updateDue(fresh, { events, sent, zone, now = /* @__PURE__ */ new Date() }) {
  if (!fresh.length) return null;
  const today = dayOf(now, zone);
  const first = fresh[0].at;
  if (dayOf(first, zone) < today) return "summary";
  if (isBusy(events, zone) || sent?.day === today && sent.count >= MOST_A_DAY) return null;
  return now.getTime() - time(fresh.at(-1).at) >= QUIET || now.getTime() - time(first) >= LONGEST ? "now" : null;
}
const sentAfter = (sent, zone, now = /* @__PURE__ */ new Date()) => {
  const day = dayOf(now, zone);
  return { day, count: (sent?.day === day ? sent.count : 0) + 1 };
};
function byPerson(events, nameOf = () => "") {
  const people = /* @__PURE__ */ new Map();
  for (const e of events) {
    const p = people.get(e.email) || { name: publicName(nameOf(e.email) || e.name, ""), joined: false, waitlist: false, books: 0, asked: [], groups: [] };
    if (e.kind === "joined" || e.kind === "waitlist") p[e.kind] = true;
    else if (e.kind === "books") p.books++;
    else (e.kind === "asked" ? p.asked : p.groups).push(e.title);
    people.set(e.email, p);
  }
  return [...people.values()];
}
const CATEGORY = "admin_updates";
const idOf = (user) => `${CATEGORY}:${user.id}`;
async function readState(entities, user) {
  const [row] = await entities.NotificationQueue.filter({ id: idOf(user) }, null, 1);
  return row?.payload || null;
}
async function saveState(entities, user, payload) {
  const [row] = await entities.NotificationQueue.filter({ id: idOf(user) }, null, 1);
  if (row) return entities.NotificationQueue.update(row.id, { payload });
  return entities.NotificationQueue.create({
    id: idOf(user),
    category: CATEGORY,
    event_type: CATEGORY,
    status: "state",
    recipient_email: normEmail(user.email),
    payload
  });
}
export {
  MOST_A_DAY,
  WEEK,
  byPerson,
  canTell,
  happened,
  isBusy,
  readState,
  saveState,
  sentAfter,
  updateDue
};
