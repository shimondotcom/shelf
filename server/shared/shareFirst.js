import { normEmail } from "./groups.js";
import { allPartners, shelfBooks, withPartners } from "./household.js";
import { connectionsOf } from "./invites.js";
const DAY = 24 * 60 * 60 * 1e3;
const NO_ANSWER_DAYS = 7;
const SHARE_FIRST = "share_first";
const usedFirst = (requests, now = Date.now()) => requests.some((r) => ["approved", "lent"].includes(r.status) || r.status === "pending" && now - new Date(r.created_date).getTime() < NO_ANSWER_DAYS * DAY);
async function mustShareFirst(entities, user, ownerEmail, now = Date.now()) {
  if (user.no_books_to_lend) return false;
  const [requests, connections, partners] = await Promise.all([
    entities.LendingRequest.filter({ requester_email: user.email, status: { $in: ["pending", "approved", "lent"] } }, "-created_date", 100),
    connectionsOf(entities, user.email),
    allPartners(entities)
  ]);
  const friends = new Set(withPartners(partners, connections.filter((c) => c.status === "accepted").map((c) => c.email)));
  const other = (email) => !friends.has(normEmail(email));
  return other(ownerEmail) && usedFirst(requests.filter((r) => other(r.owner_email)), now) && !(await shelfBooks(entities, user, {}, 100)).length;
}
const saidNoBooks = (entities, user) => entities.User.update(user.id, { no_books_to_lend: (/* @__PURE__ */ new Date()).toISOString() });
export {
  NO_ANSWER_DAYS,
  SHARE_FIRST,
  mustShareFirst,
  saidNoBooks,
  usedFirst
};
