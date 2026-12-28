import { createHash, randomInt } from "node:crypto";
import { normEmail, publicName } from "./groups.ts";
import { availableBooks, connectionsOf } from "./invites.ts";

// The page of covers Dewey links to (/s/<id>): what one person can borrow from a friend, a
// group or everyone they know. They may only have a WhatsApp number, so it opens without
// signing in.
//
// A link lasts a week. The first device to open it keeps it, so a forwarded link shows
// nothing, and every visit checks they are still friends or still in the group. The page
// only lists books. Borrowing goes through their own chat with Dewey, so the link can't act
// as them the way a sign-in link could.
//
// An id is the person's books_key, then the link's own secret. Both live in the `extra` of
// their users row, which only they can read.
//
// scope: { friend_id } | { group: { id, name } } | {} (as in availableBooks)
const LIFE_MS = 7 * 24 * 3600 * 1000;
const PART = 6;
const KEEP = 20;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";

const random = () => Array.from({ length: PART }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const hash = (s: string) => createHash("sha256").update(s).digest("base64url").slice(0, 27);

export async function bookPageLink(entities, user, scope: any = {}, now = Date.now()) {
  const fresh = await entities.User.get(user.id);
  const key = fresh.books_key || random();
  const secret = random();
  const page = {
    secret,
    expires: now + LIFE_MS,
    ...(scope.group ? { group: scope.group.id } : scope.friend_id ? { friend: scope.friend_id } : {}),
  };
  const pages = (fresh.book_pages || []).filter((p) => p.expires >= now).slice(1 - KEEP);
  await entities.User.update(user.id, { books_key: key, book_pages: [...pages, page] });
  return `${APP_URL()}/s/${key}${secret}`;
}

// device: a random secret the browser made and keeps.
// -> { status: "expired" | "other_device" | "gone" }
//  | { status: "ok", name, books: [{ title, author, owner, cover, subjects }] }   name: friend or group, or null
export async function openBookPage(entities, { id, device }, now = Date.now()) {
  if (typeof id !== "string" || !/^[A-Za-z0-9]{12}$/.test(id)) return { status: "expired" };
  const [user] = await entities.User.filter({ books_key: id.slice(0, PART) }, null, 1);
  const page = (user?.book_pages || []).find((p) => p.secret === id.slice(PART));
  if (!page || page.expires < now || user.disabled) return { status: "expired" };
  if (typeof device !== "string" || device.length < 16 || device.length > 100) return { status: "other_device" };
  if (page.device && page.device !== hash(device)) return { status: "other_device" };

  let scope = {};
  let name = null;
  if (page.friend) {
    const [friend] = await entities.User.filter({ id: page.friend }, null, 1);
    const connected = friend && !friend.disabled && (await connectionsOf(entities, user.email))
      .some((c) => c.status === "accepted" && normEmail(c.email) === normEmail(friend.email));
    if (!connected) return { status: "gone" };
    scope = { friend: friend.email };
    name = publicName(friend.full_name || friend.username, null);
  } else if (page.group) {
    const [membership] = await entities.GroupMembership.filter({ group_id: page.group, user_email: normEmail(user.email), status: "active" });
    if (!membership) return { status: "gone" };
    name = membership.group_name;
    scope = { group: { id: page.group, name } };
  }

  if (!page.device) {
    await entities.User.update(user.id, { book_pages: user.book_pages.map((p) => (p === page ? { ...p, device: hash(device) } : p)) });
  }
  const { books } = await availableBooks(entities, user, scope, { genres: true });
  return { status: "ok", name, books: books.map(({ title, author, owner, cover, subjects }) => ({ title, author, owner, cover, subjects })) };
}
