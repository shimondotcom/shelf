import { createHash, randomInt } from "node:crypto";
import { normEmail, publicName } from "./groups.ts";
import { household } from "./household.ts";
import { MOST_WANTS, starBook } from "./wantList.ts";
import { wants } from "./wants.ts";
import { availableBooks, connectionsOf } from "./invites.ts";

// The page of covers Dewey links to (/s/<id>): what one person can borrow from a friend, a
// group or everyone they know. They may only have a WhatsApp number, so it opens without
// signing in.
//
// A link lasts a week. The first device to open it keeps it, so a forwarded link shows
// nothing, and every visit checks they are still friends or still in the group. Borrowing
// goes through their own chat with Dewey, so the link can't act as them the way a sign-in
// link could. All it can change is the star on the books it lists ("Want to read"), and it
// shows only the stars given on this device, never what else is on their list.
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

// Whose link it is and what it may show. device: a random secret the browser made and keeps.
// -> { status: "expired" | "other_device" | "gone" } | { user, page, scope, name }   name: friend or group, or null
async function findPage(entities, { id, device }, now) {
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
  return { user, page, scope, name };
}

const wishesOf = (entities, user) => entities.BookWish.filter({ user_email: normEmail(user.email) }, "-created_date", MOST_WANTS);
const asBook = (b) => ({ id: b.book_id, title: b.title, author: b.author, status: b.status });

// -> a status, as in findPage
//  | { status: "ok", name, in_group, books: [{ id, title, author, owner, cover, subjects, starred }], has_books }
// has_books: they've added some of their own.
export async function openBookPage(entities, { id, device }, now = Date.now()) {
  const found = await findPage(entities, { id, device }, now);
  if (found.status) return found;
  const { user, page, scope, name } = found;
  const [{ books }, wishes, own] = await Promise.all([
    availableBooks(entities, user, scope, { genres: true }),
    wishesOf(entities, user),
    household(entities, user.email).then((emails) => entities.Book.filter({ owner_email: { $in: emails } }, null, 1)),
  ]);
  const here = wishes.filter((w) => w.page_device === hash(device));
  return {
    status: "ok", name, in_group: !!page.group, has_books: own.length > 0,
    books: books.map((b) => ({ id: b.book_id, title: b.title, author: b.author, owner: b.owner, cover: b.cover, subjects: b.subjects, starred: here.some((w) => wants(w, asBook(b))) })),
  };
}

// The star on one of the books on the page. Taking it off works only for a star given here.
export async function starOnPage(entities, { id, device, book_id, want }, now = Date.now()) {
  const found = await findPage(entities, { id, device }, now);
  if (found.status) return found;
  const { user, scope } = found;
  const [{ books }, wishes] = await Promise.all([availableBooks(entities, user, scope), wishesOf(entities, user)]);
  const hit = books.find((b) => b.book_id === book_id);
  if (!hit) return { status: "gone" };
  const book = asBook(hit);
  if (want) {
    if (!(await starBook(entities, normEmail(user.email), wishes, book, { page_device: hash(device) }))) return { status: "full" };
  } else {
    await Promise.all(wishes.filter((w) => w.page_device === hash(device) && wants(w, book)).map((w) => entities.BookWish.delete(w.id)));
  }
  return { status: "ok" };
}
