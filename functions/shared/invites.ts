// Invite links that open WhatsApp: the friend links and group links behind both Dewey
// (server/agent/inviteDeps.js) and the website (functions/getInviteLink.ts).
//
// A link is https://wa.me/<Dewey>?text=Join%20<code>. Pressing send gives the sender an
// account (WhatsApp proves the number is theirs) and then:
//   - a friend link connects them with the person whose link it is
//   - a group link puts them in the group, and only there: members don't become friends
//
// Codes live in the `extra` field dewey_code of users and lending_groups.
//
// `entities` is a service-role entity client.
import { adminCount, groupSharedBooks, normEmail, publicName, upsertActiveMember } from "./groups.ts";
import { sendAlert } from "./whatsappAlerts.ts";

const DEWEY_NUMBER = () => (Deno.env.get("DEWEY_WHATSAPP_NUMBER") || "16206478408").replace(/\D/g, "");

// No 0/O, 1/I/L: people may type these by hand. Always at least one digit, so that
// "join something" in an ordinary sentence is never taken for a code.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const CODE_LENGTH = 8;

export function newCode() {
  const alphabet = LETTERS + DIGITS;
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH * 4));
    // Drop bytes past the last full multiple, so every character is equally likely.
    const code = [...bytes].filter((b) => b < 256 - (256 % alphabet.length))
      .slice(0, CODE_LENGTH).map((b) => alphabet[b % alphabet.length]).join("");
    if (code.length === CODE_LENGTH && /\d/.test(code)) return code;
  }
}

export function readJoinCode(text) {
  const m = String(text || "").trim().match(/^(?:(?:hi|hey|hello|היי|הי|שלום)?[\s,!]*(?:dewey|דיואי)?[\s,!]*)?(?:join|הצטרפות)[\s:]+([a-z0-9]{8})(?![a-z0-9])/i);
  return m && /\d/.test(m[1]) ? m[1].toUpperCase() : null;
}

// The text is what the new person sends, so its language is the one Dewey answers in.
export const joinLink = (code, locale = "en") =>
  `https://wa.me/${DEWEY_NUMBER()}?text=${encodeURIComponent(`${locale === "he" ? "הצטרפות" : "Join"} ${code}`)}`;

// No emoji: WhatsApp on a computer turns the ones in a share link into "�".
// Forwarded to friends, so it's in the sender's own language (the chat's, or users.locale).
export const friendMessage = (code, locale = "en") => (locale === "he"
  ? `בואו נשאיל ספרים אחד לשני ב-Shelf. לוחצים כאן ושולחים את ההודעה, ונוכל לראות אחד את הספרים של השני. בלי אפליקציה:\n${joinLink(code, "he")}`
  : `Let's borrow each other's books on Shelf. Tap this and press send, and we'll see each other's books. No app needed:\n${joinLink(code)}`);

export const groupMessage = (code, name, locale = "en") => (locale === "he"
  ? `בואו נשאיל ספרים אחד לשני! לוחצים כאן ושולחים את ההודעה כדי להצטרף ל"${name}" ב-Shelf. בלי אפליקציה. חברי הקבוצה רואים את השמות והספרים של כולם:\n${joinLink(code, "he")}`
  : `Let's lend each other books! Tap this and press send to join "${name}" on Shelf. No app needed. Members see each other's names and books:\n${joinLink(code)}`);

export async function friendInvite(entities, user, { reset = false } = {}) {
  const fresh = await entities.User.get(user.id);
  let code = fresh.dewey_code;
  if (!code || reset) {
    code = newCode();
    await entities.User.update(user.id, { dewey_code: code });
  }
  const locale = user.lang || user.locale;
  return { url: joinLink(code, locale), message: friendMessage(code, locale) };
}

// The caller has already checked that the person is an admin of this group.
export async function groupInvite(entities, group, locale = "en") {
  let code = group.dewey_code;
  if (!code) {
    code = newCode();
    await entities.LendingGroup.update(group.id, { dewey_code: code });
  }
  return { url: joinLink(code, locale), message: groupMessage(code, group.name, locale) };
}

// People can edit their own row, so a code found twice was copied: trust neither.
async function findCode(entities, code) {
  const [users, groups] = await Promise.all([
    entities.User.filter({ dewey_code: code }, null, 2),
    entities.LendingGroup.filter({ dewey_code: code }, null, 2),
  ]);
  if (users.length + groups.length !== 1) return {};
  return { inviter: users[0], group: groups[0] };
}

const sameEmail = (a, b) => normEmail(a) === normEmail(b);

export async function connectionsOf(entities, email) {
  const all = await entities.Connection.list("-created_date", 5000);
  return all
    .filter((c) => sameEmail(c.requester_email, email) || sameEmail(c.recipient_email, email))
    .map((c) => {
      const mine = sameEmail(c.requester_email, email);
      return {
        id: c.id, status: c.status,
        email: mine ? c.recipient_email : c.requester_email,
        name: mine ? c.recipient_name : c.requester_name,
      };
    });
}

// -> { kind: 'invalid' | 'self' | 'removed' }
//  | { kind: 'friend', already, name, email, undo }
//  | { kind: 'group', already, id, name, members, undo }
export async function joinByCode(entities, user, code) {
  const { inviter, group } = await findCode(entities, code);

  if (inviter && !inviter.disabled) {
    if (sameEmail(inviter.email, user.email)) return { kind: "self" };
    const name = publicName(inviter.full_name || inviter.username, "your friend");
    const result = { kind: "friend", name, email: inviter.email };
    const existing = (await connectionsOf(entities, user.email)).find((c) => sameEmail(c.email, inviter.email));
    if (existing?.status === "accepted") return { ...result, already: true };
    const connection = existing
      ? await entities.Connection.update(existing.id, { status: "accepted" })
      : await entities.Connection.create({
        requester_email: inviter.email,
        requester_name: inviter.full_name,
        recipient_email: user.email,
        recipient_name: user.full_name,
        status: "accepted",
      });
    await entities.Notification.create({
      recipient_email: inviter.email,
      type: "friend_joined",
      title: "New friend on Shelf",
      message: `${publicName(user.full_name, "Someone")} used your invite link. You can now see each other's books.`,
      read: false,
    }).catch((e) => console.error("friend_joined notification", e.message));
    // Once per person, so undoing and joining again can't flood the inviter. Groups get
    // only the website notification: a busy group would mean a message per member.
    await sendAlert({ asServiceRole: { entities } }, inviter.email, "invite_joined", [publicName(user.full_name, "Someone")],
      { key: `invite_joined:${inviter.id}:${user.id}` });
    return { ...result, already: false, undo: { kind: "friend", id: connection.id, name } };
  }

  if (group && group.join_link_active) {
    const rows = await entities.GroupMembership.filter({ group_id: group.id });
    const mine = rows.find((m) => sameEmail(m.user_email, user.email));
    // An admin took them out: a link must not let them back in.
    if (mine?.status === "removed") return { kind: "removed", name: group.name };
    const active = rows.filter((m) => m.status === "active").length;
    const result = { kind: "group", id: group.id, name: group.name };
    if (mine?.status === "active") return { ...result, already: true, members: active };
    const membership = await upsertActiveMember({ asServiceRole: { entities } }, {
      group,
      email: user.email,
      name: publicName(user.full_name, "A member"),
      joinMethod: "whatsapp_link",
      invitedBy: group.owner_email,
    });
    await entities.Notification.create({
      recipient_email: group.owner_email,
      type: "group_joined",
      title: "New group member",
      message: `${publicName(user.full_name, "Someone")} joined "${group.name}" with the WhatsApp link.`,
      read: false,
    }).catch((e) => console.error("group_joined notification", e.message));
    return { ...result, already: false, members: active + 1, undo: { kind: "group", id: membership.id, name: group.name } };
  }

  return { kind: "invalid" };
}

// -> true, or false when they are the group's only admin.
export async function leaveGroup(entities, membership) {
  if (membership.role === "admin" && (await adminCount({ asServiceRole: { entities } }, membership.group_id)) <= 1) return false;
  // "left", not "removed": the link still works if they change their mind.
  await entities.GroupMembership.update(membership.id, { status: "left", role: "member" });
  return true;
}

// Books this person could borrow now, newest first but taking turns between owners, so
// one big shelf doesn't hide everyone else's.
// scope: { friend: email } | { group: { id, name } } | {} for all their friends and groups
// -> { total, books: [{ book_id, title, author, owner, source, group_name, group_id, status }], alone }
export async function availableBooks(entities, user, scope = {}) {
  const found = new Map();
  const add = (books, extra) => {
    for (const b of books) {
      if (b.status !== "available" || found.has(b.id) || sameEmail(b.owner_email, user.email)) continue;
      found.set(b.id, {
        book_id: b.id, title: b.title, author: b.author || "", status: b.status,
        owner: publicName(b.owner_name, "A member"), owner_key: normEmail(b.owner_email), at: b.created_date || "", ...extra,
      });
    }
  };

  let people = 0;
  if (!scope.group) {
    const emails = scope.friend
      ? [scope.friend]
      : (await connectionsOf(entities, user.email)).filter((c) => c.status === "accepted").map((c) => c.email);
    people += emails.length;
    const both = [...new Set(emails.filter(Boolean).flatMap((e) => [e, normEmail(e)]))];
    if (both.length) add(await entities.Book.filter({ owner_email: { $in: both }, status: "available" }), { source: "friend" });
  }
  if (!scope.friend) {
    const groups = scope.group
      ? [scope.group]
      : (await entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" }))
        .map((m) => ({ id: m.group_id, name: m.group_name }));
    people += groups.length;
    for (const g of groups) {
      add(await groupSharedBooks({ asServiceRole: { entities } }, g.id), { source: "group", group_id: g.id, group_name: g.name });
    }
  }

  const byOwner = new Map();
  for (const b of [...found.values()].sort((a, z) => String(z.at).localeCompare(String(a.at)))) {
    if (!byOwner.has(b.owner_key)) byOwner.set(b.owner_key, []);
    byOwner.get(b.owner_key).push(b);
  }
  const books = [];
  for (let i = 0; books.length < found.size; i++) {
    for (const list of byOwner.values()) if (list[i]) books.push(list[i]);
  }
  return { total: books.length, books: books.map(({ owner_key, at, ...b }) => b), alone: people === 0 };
}
