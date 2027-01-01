// Dewey texts people about books on their shelf that have no cover anywhere, so they can send a
// photo of it (Shimon, December 2026). Each book is mentioned once, here or when it was added
// (server/agent/coverAsk.js): books.extra.cover_asked says when.
import { normEmail } from "./groups.ts";
import { canSendNow, isShabbat } from "./shabbat.ts";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
// Right after they add books (Shimon, December 2026: "it's not as much of a pain if it's ASAP"),
// once nothing happened for a few minutes, so that all of them are in one text. Longer while
// Dewey waits for an answer to something else.
const SETTLED = 5 * MINUTE;
const ANSWERING = HOUR;
const JUST_NOW = HOUR; // they're awake, even at night
const NEW = 24 * HOUR;
// About books from before that, one text a week.
const APART = 7 * 24 * HOUR;

const before = (date, ms, now) => !date || now.getTime() - new Date(date).getTime() >= ms;

// Books nobody has been asked about, by owner: [[email, books]]. A lent book waits until it's
// back, because its owner can't take a photo of it.
export async function bareBooks(entities) {
  const lists = await Promise.all([null, ""].map((cover_image) => entities.Book.filter({ cover_image, cover_asked: null }, "created_date")));
  const owners = new Map();
  for (const b of lists.flat()) {
    if (b.status === "checked_out" || !b.owner_email) continue;
    const email = normEmail(b.owner_email);
    owners.set(email, [...(owners.get(email) || []), b]);
  }
  return [...owners];
}

const asking = ({ pending, isbn_ask, unread_photo, shelf, hand, task, offer }: any) => !!(pending?.length || isbn_ask || unread_photo || shelf || hand || task || offer?.suggested);

// contact: from alertContact. places: where they may be (placesOf).
export function isTime(user, books, contact, places, now = new Date()) {
  const added = (ms) => books.some((b) => !before(b.created_date, ms, now));
  if (added(SETTLED) || !before(contact.last_inbound_at, asking(user.agent_state || {}) ? ANSWERING : SETTLED, now)) return false;
  if (!added(NEW) && !before(user.covers_texted, APART, now)) return false;
  if (added(JUST_NOW)) return !isShabbat(places, now);
  // canSendNow goes by the sun and starts at 7, which was 6:40 for the first person who got this. An
  // hour later is better, unless they may be in several places and that leaves hardly any time.
  const sure = new Set(places.map(String)).size === 1;
  return canSendNow(places, now) && (!sure || canSendNow(places, new Date(now.getTime() - HOUR)));
}
