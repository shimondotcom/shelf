// Share to borrow (Shimon, December 2026): borrowing from friends is always open. From anyone else,
// such as people in the same group, the first book is just asked for; before the second, someone
// with nothing on their shelf is asked for a photo of books they'd lend. Looking at books never
// depends on it. requestBook decides, so it's the same for the website, Dewey and assistants.
// A membership may become the other choice one day ("share your shelf or become a member"): it
// isn't sold yet, so nothing says so; a member would return early in mustShareFirst.
//
//   users.extra.asked_to_share   -> when they were first asked, for the admin page
//   users.extra.no_books_to_lend -> when they said they have none: taken at their word, for good
//
// `entities` is a service-role entity client.
import { normEmail } from "./groups.ts";
import { allPartners, shelfBooks, withPartners } from "./household.ts";
import { connectionsOf } from "./invites.ts";

const DAY = 24 * 60 * 60 * 1000;
// A request nobody has answered for this long isn't a book they got, so it stops counting.
export const NO_ANSWER_DAYS = 7;

export const SHARE_FIRST = "share_first"; // `code` in requestBook's answer

// Declined and cancelled requests don't count: they got nothing from them.
export const usedFirst = (requests, now = Date.now()) => requests.some((r) =>
  ["approved", "lent"].includes(r.status) || (r.status === "pending" && now - new Date(r.created_date).getTime() < NO_ANSWER_DAYS * DAY));

// ownerEmail: whose book they ask for now.
export async function mustShareFirst(entities, user, ownerEmail, now = Date.now()) {
  if (user.no_books_to_lend) return false;
  const [requests, connections, partners] = await Promise.all([
    entities.LendingRequest.filter({ requester_email: user.email, status: { $in: ["pending", "approved", "lent"] } }, "-created_date", 100),
    connectionsOf(entities, user.email), allPartners(entities),
  ]);
  // Whoever shares a shelf with a friend counts as one: their books are together. Only the
  // connection decides, never whether the owner said they know them, which stays private.
  const friends = new Set(withPartners(partners, connections.filter((c) => c.status === "accepted").map((c) => c.email)));
  const other = (email) => !friends.has(normEmail(email));
  return other(ownerEmail) && usedFirst(requests.filter((r) => other(r.owner_email)), now) && !(await shelfBooks(entities, user, {}, 100)).length;
}

export const saidNoBooks = (entities, user) => entities.User.update(user.id, { no_books_to_lend: new Date().toISOString() });
