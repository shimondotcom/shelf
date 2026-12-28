import { normEmail } from "./groups.js";
const HOUR = 60 * 60 * 1e3;
const SETTLED = HOUR;
const APART = 7 * 24 * HOUR;
const before = (date, ms, now) => !date || now.getTime() - new Date(date).getTime() >= ms;
async function bareBooks(entities) {
  const lists = await Promise.all([null, ""].map((cover_image) => entities.Book.filter({ cover_image, cover_asked: null }, "created_date")));
  const owners = /* @__PURE__ */ new Map();
  for (const b of lists.flat()) {
    if (b.status === "checked_out" || !b.owner_email) continue;
    const email = normEmail(b.owner_email);
    owners.set(email, [...owners.get(email) || [], b]);
  }
  return [...owners];
}
const isTime = (user, books, contact, now = /* @__PURE__ */ new Date()) => before(user.covers_texted, APART, now) && before(contact.last_inbound_at, SETTLED, now) && books.every((b) => before(b.created_date, SETTLED, now));
export {
  SETTLED,
  bareBooks,
  isTime
};
