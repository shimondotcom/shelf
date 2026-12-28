// Dewey texts people about books on their shelf that have no cover anywhere, so they can send a
// photo of it (Shimon, December 2026). Each book is mentioned once, here or when it was added
// (server/agent/coverAsk.js): books.extra.cover_asked says when.
import { normEmail } from "./groups.ts";

const HOUR = 60 * 60 * 1000;
// They may still be adding books, or talking to Dewey, who asks about new ones himself.
export const SETTLED = HOUR;
// However many books they add, one such text a week.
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

// contact: from alertContact.
export const isTime = (user, books, contact, now = new Date()) =>
  before(user.covers_texted, APART, now) && before(contact.last_inbound_at, SETTLED, now) && books.every((b) => before(b.created_date, SETTLED, now));
