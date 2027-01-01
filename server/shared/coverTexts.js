import { normEmail } from "./groups.js";
import { canSendNow, isShabbat } from "./shabbat.js";
const MINUTE = 60 * 1e3;
const HOUR = 60 * MINUTE;
const SETTLED = 5 * MINUTE;
const ANSWERING = HOUR;
const JUST_NOW = HOUR;
const NEW = 24 * HOUR;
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
const asking = ({ pending, isbn_ask, unread_photo, shelf, hand, task, offer }) => !!(pending?.length || isbn_ask || unread_photo || shelf || hand || task || offer?.suggested);
function isTime(user, books, contact, places, now = /* @__PURE__ */ new Date()) {
  const added = (ms) => books.some((b) => !before(b.created_date, ms, now));
  if (added(SETTLED) || !before(contact.last_inbound_at, asking(user.agent_state || {}) ? ANSWERING : SETTLED, now)) return false;
  if (!added(NEW) && !before(user.covers_texted, APART, now)) return false;
  if (added(JUST_NOW)) return !isShabbat(places, now);
  const sure = new Set(places.map(String)).size === 1;
  return canSendNow(places, now) && (!sure || canSendNow(places, new Date(now.getTime() - HOUR)));
}
export {
  bareBooks,
  isTime
};
