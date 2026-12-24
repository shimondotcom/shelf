import { adminCount, groupSharedBooks, normEmail, publicName, upsertActiveMember } from "./groups.js";
import { sendAlert } from "./whatsappAlerts.js";
const DEWEY_NUMBER = () => (Deno.env.get("DEWEY_WHATSAPP_NUMBER") || "16206478408").replace(/\D/g, "");
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const CODE_LENGTH = 8;
function newCode() {
  const alphabet = LETTERS + DIGITS;
  for (; ; ) {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH * 4));
    const code = [...bytes].filter((b) => b < 256 - 256 % alphabet.length).slice(0, CODE_LENGTH).map((b) => alphabet[b % alphabet.length]).join("");
    if (code.length === CODE_LENGTH && /\d/.test(code)) return code;
  }
}
function readJoinCode(text) {
  const m = String(text || "").trim().match(/^(?:(?:hi|hey|hello|היי|הי|שלום)?[\s,!]*(?:dewey|דיואי)?[\s,!]*)?(?:join|הצטרפות)[\s:]+([a-z0-9]{8})(?![a-z0-9])/i);
  return m && /\d/.test(m[1]) ? m[1].toUpperCase() : null;
}
const joinLink = (code, locale = "en") => `https://wa.me/${DEWEY_NUMBER()}?text=${encodeURIComponent(`${locale === "he" ? "\u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA" : "Join"} ${code}`)}`;
const friendMessage = (code, locale = "en") => locale === "he" ? `\u{1F4DA} \u05D1\u05D5\u05D0\u05D5 \u05E0\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DC\u05E9\u05E0\u05D9 \u05D1-Shelf. \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4, \u05D5\u05E0\u05D5\u05DB\u05DC \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D7\u05D3 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05E0\u05D9. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4:
${joinLink(code, "he")}` : `\u{1F4DA} Let's borrow each other's books on Shelf. Tap this and press send, and we'll see each other's books. No app needed:
${joinLink(code)}`;
const groupMessage = (code, name, locale = "en") => locale === "he" ? `\u{1F4DA} \u05D1\u05D5\u05D0\u05D5 \u05E0\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DC\u05E9\u05E0\u05D9! \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D4\u05E6\u05D8\u05E8\u05E3 \u05DC"${name}" \u05D1-Shelf. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4. \u05D7\u05D1\u05E8\u05D9 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E8\u05D5\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05DE\u05D5\u05EA \u05D5\u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05DB\u05D5\u05DC\u05DD:
${joinLink(code, "he")}` : `\u{1F4DA} Let's lend each other books! Tap this and press send to join "${name}" on Shelf. No app needed. Members see each other's names and books:
${joinLink(code)}`;
async function friendInvite(entities, user, { reset = false } = {}) {
  const fresh = await entities.User.get(user.id);
  let code = fresh.dewey_code;
  if (!code || reset) {
    code = newCode();
    await entities.User.update(user.id, { dewey_code: code });
  }
  const locale = user.lang || user.locale;
  return { url: joinLink(code, locale), message: friendMessage(code, locale) };
}
async function groupInvite(entities, group, locale = "en") {
  let code = group.dewey_code;
  if (!code) {
    code = newCode();
    await entities.LendingGroup.update(group.id, { dewey_code: code });
  }
  return { url: joinLink(code, locale), message: groupMessage(code, group.name, locale) };
}
async function findCode(entities, code) {
  const [users, groups] = await Promise.all([
    entities.User.filter({ dewey_code: code }, null, 2),
    entities.LendingGroup.filter({ dewey_code: code }, null, 2)
  ]);
  if (users.length + groups.length !== 1) return {};
  return { inviter: users[0], group: groups[0] };
}
const sameEmail = (a, b) => normEmail(a) === normEmail(b);
async function connectionsOf(entities, email) {
  const all = await entities.Connection.list("-created_date", 5e3);
  return all.filter((c) => sameEmail(c.requester_email, email) || sameEmail(c.recipient_email, email)).map((c) => {
    const mine = sameEmail(c.requester_email, email);
    return {
      id: c.id,
      status: c.status,
      email: mine ? c.recipient_email : c.requester_email,
      name: mine ? c.recipient_name : c.requester_name
    };
  });
}
async function joinByCode(entities, user, code) {
  const { inviter, group } = await findCode(entities, code);
  if (inviter && !inviter.disabled) {
    if (sameEmail(inviter.email, user.email)) return { kind: "self" };
    const name = publicName(inviter.full_name || inviter.username, "your friend");
    const result = { kind: "friend", name, email: inviter.email };
    const existing = (await connectionsOf(entities, user.email)).find((c) => sameEmail(c.email, inviter.email));
    if (existing?.status === "accepted") return { ...result, already: true };
    const connection = existing ? await entities.Connection.update(existing.id, { status: "accepted" }) : await entities.Connection.create({
      requester_email: inviter.email,
      requester_name: inviter.full_name,
      recipient_email: user.email,
      recipient_name: user.full_name,
      status: "accepted"
    });
    await entities.Notification.create({
      recipient_email: inviter.email,
      type: "friend_joined",
      title: "New friend on Shelf",
      message: `${publicName(user.full_name, "Someone")} used your invite link. You can now see each other's books.`,
      read: false
    }).catch((e) => console.error("friend_joined notification", e.message));
    await sendAlert(
      { asServiceRole: { entities } },
      inviter.email,
      "invite_joined",
      [publicName(user.full_name, "Someone")],
      { key: `invite_joined:${inviter.id}:${user.id}` }
    );
    return { ...result, already: false, undo: { kind: "friend", id: connection.id, name } };
  }
  if (group && group.join_link_active) {
    const rows = await entities.GroupMembership.filter({ group_id: group.id });
    const mine = rows.find((m) => sameEmail(m.user_email, user.email));
    if (mine?.status === "removed") return { kind: "removed", name: group.name };
    const active = rows.filter((m) => m.status === "active").length;
    const result = { kind: "group", id: group.id, name: group.name };
    if (mine?.status === "active") return { ...result, already: true, members: active };
    const membership = await upsertActiveMember({ asServiceRole: { entities } }, {
      group,
      email: user.email,
      name: publicName(user.full_name, "A member"),
      joinMethod: "whatsapp_link",
      invitedBy: group.owner_email
    });
    await entities.Notification.create({
      recipient_email: group.owner_email,
      type: "group_joined",
      title: "New group member",
      message: `${publicName(user.full_name, "Someone")} joined "${group.name}" with the WhatsApp link.`,
      read: false
    }).catch((e) => console.error("group_joined notification", e.message));
    return { ...result, already: false, members: active + 1, undo: { kind: "group", id: membership.id, name: group.name } };
  }
  return { kind: "invalid" };
}
async function leaveGroup(entities, membership) {
  if (membership.role === "admin" && await adminCount({ asServiceRole: { entities } }, membership.group_id) <= 1) return false;
  await entities.GroupMembership.update(membership.id, { status: "left", role: "member" });
  return true;
}
async function availableBooks(entities, user, scope = {}) {
  const found = /* @__PURE__ */ new Map();
  const add = (books2, extra) => {
    for (const b of books2) {
      if (b.status !== "available" || found.has(b.id) || sameEmail(b.owner_email, user.email)) continue;
      found.set(b.id, {
        book_id: b.id,
        title: b.title,
        author: b.author || "",
        status: b.status,
        owner: publicName(b.owner_name, "A member"),
        owner_key: normEmail(b.owner_email),
        at: b.created_date || "",
        ...extra
      });
    }
  };
  let people = 0;
  if (!scope.group) {
    const emails = scope.friend ? [scope.friend] : (await connectionsOf(entities, user.email)).filter((c) => c.status === "accepted").map((c) => c.email);
    people += emails.length;
    const both = [...new Set(emails.filter(Boolean).flatMap((e) => [e, normEmail(e)]))];
    if (both.length) add(await entities.Book.filter({ owner_email: { $in: both }, status: "available" }), { source: "friend" });
  }
  if (!scope.friend) {
    const groups = scope.group ? [scope.group] : (await entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" })).map((m) => ({ id: m.group_id, name: m.group_name }));
    people += groups.length;
    for (const g of groups) {
      add(await groupSharedBooks({ asServiceRole: { entities } }, g.id), { source: "group", group_id: g.id, group_name: g.name });
    }
  }
  const byOwner = /* @__PURE__ */ new Map();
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
export {
  availableBooks,
  connectionsOf,
  friendInvite,
  friendMessage,
  groupInvite,
  groupMessage,
  joinByCode,
  joinLink,
  leaveGroup,
  newCode,
  readJoinCode
};
