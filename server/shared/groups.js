import { appendUnsubscribeLink, shouldSkipEmail } from "./emailUnsubscribe.js";
import { paragraph, strong, esc, link } from "./emailLayout.js";
import { emailKit, emailLang } from "./emailLanguage.js";
import { askForBooks, askToStart, booksToBorrow, notOpenYet } from "../agent/groupBooks.js";
import { goalOf, isClosed, openIfReady } from "./groupGoal.js";
import { letInByGroup } from "./inviteOnly.js";
import { allPartners, shelfName, withPartners } from "./household.js";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.js";
const APP_URL = () => (Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "");
const normEmail = (email) => (email || "").trim().toLowerCase();
const PHONE_DOMAIN = "@phone.shelf.is";
const publicEmail = (email, viewer = null) => normEmail(email).endsWith(PHONE_DOMAIN) && normEmail(email) !== normEmail(viewer) ? "" : email;
const publicName = (name, fallback) => {
  const n = String(name || "").trim();
  return !n || n.includes("@") ? fallback : n;
};
const personName = (name, email, t = (s) => s) => publicEmail(name) || publicEmail(email) || (normEmail(name) || normEmail(email) ? t("Someone from WhatsApp") : "");
function newToken() {
  return crypto.randomUUID().replace(/-/g, "");
}
async function activeMembership(api, groupId, email) {
  if (!groupId || !email) return null;
  const rows = await api.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    user_email: normEmail(email),
    status: "active"
  });
  return rows[0] || null;
}
async function adminMembership(api, groupId, email) {
  const membership = await activeMembership(api, groupId, email);
  return membership && membership.role === "admin" ? membership : null;
}
async function adminCount(api, groupId) {
  const rows = await api.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    role: "admin",
    status: "active"
  });
  return rows.length;
}
async function upsertActiveMember(api, { group, email, name, role = "member", joinMethod, invitedBy = null }) {
  const normalized = normEmail(email);
  const data = {
    group_id: group.id,
    group_name: group.name,
    user_email: normalized,
    user_name: name || normalized,
    role,
    status: "active",
    join_method: joinMethod,
    invited_by_email: invitedBy,
    joined_at: (/* @__PURE__ */ new Date()).toISOString(),
    // Someone let in again chooses again whether to be on the reading board.
    board: null,
    claps: null
  };
  await letInByGroup(api.asServiceRole.entities, normalized);
  const existing = await api.asServiceRole.entities.GroupMembership.filter({
    group_id: group.id,
    user_email: normalized
  });
  const membership = existing[0] ? await api.asServiceRole.entities.GroupMembership.update(existing[0].id, data) : await api.asServiceRole.entities.GroupMembership.create(data);
  await openIfReady(api.asServiceRole.entities, group.id, normalized);
  return membership;
}
const groupSharingOn = (user) => (user?.share_books_with_groups ?? true) !== false;
async function groupSharedBooks(api, groupId, { evenClosed = false } = {}) {
  const [members, [group]] = await Promise.all([
    api.asServiceRole.entities.GroupMembership.filter({ group_id: groupId, status: "active" }),
    evenClosed ? [] : api.asServiceRole.entities.LendingGroup.filter({ id: groupId }, null, 1)
  ]);
  if (isClosed(group)) return [];
  const inGroup = new Set(members.map((m) => normEmail(m.user_email)).filter(Boolean));
  if (inGroup.size === 0) return [];
  const partners = await allPartners(api.asServiceRole.entities);
  const emails = withPartners(partners, [...inGroup]);
  const [users, books] = await Promise.all([
    api.asServiceRole.entities.User.filter({ email: { $in: emails } }),
    api.asServiceRole.entities.Book.filter({ owner_email: { $in: emails } })
  ]);
  const optedOut = new Set(users.filter((u) => !groupSharingOn(u)).map((u) => normEmail(u.email)));
  const nameOf = new Map(users.map((u) => [normEmail(u.email), publicName(u.full_name, "")]));
  const shared = (owner) => !optedOut.has(owner) && [owner, partners.get(owner)].some((e) => inGroup.has(e) && !optedOut.has(e));
  return books.map((b) => ({ ...b, owner_name: shelfName(partners, (e) => nameOf.get(e), b.owner_email) || b.owner_name || "" })).filter((b) => b.status !== "personal" && shared(normEmail(b.owner_email))).sort((a, b) => {
    if (a.status !== b.status) return a.status === "available" ? -1 : 1;
    return (a.title || "").localeCompare(b.title || "");
  });
}
const inviteUrl = (token) => `${APP_URL()}/group-invite/${token}`;
async function sendGroupInviteEmail(api, { to, groupName, inviterName, inviterEmail, token, alerted = false }) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || !to) return { sent: false };
  if (await shouldSkipEmail(api, to, "marketing")) return { sent: false };
  const { t, subjectLine, renderEmail } = emailKit(await emailLang(api, to, inviterEmail));
  const invitation = inviteUrl(token);
  const html = renderEmail({
    appUrl: APP_URL(),
    preheader: t("{inviterName} invited you to {groupName}, a private lending group on Shelf.", { inviterName: inviterName || t("A Shelf member"), groupName }),
    eyebrow: t("Group invitation"),
    heading: t("You're invited to {groupName}", { groupName }),
    bodyHtml: paragraph(t("{inviterName} invited you to join {groupName}, a private lending group on Shelf.", { inviterName: esc(inviterName || t("A Shelf member")), groupName: strong(groupName) })) + paragraph(t("Members share books with each other, so you can borrow from people in your community without adding them one by one.")),
    cta: { label: t("Review the invitation"), url: invitation },
    afterCtaHtml: paragraph(t("If you don't have a Shelf account yet, signing up takes a minute and this invitation will be waiting."), { muted: true, small: true, margin: "16px 0 0" }),
    footerNote: channelNote(t, alerted)
  });
  return sendGroupEmail(apiKey, to, subjectLine(t("You're invited to join {groupName} on Shelf", { groupName })), html);
}
async function sendGroupEmail(apiKey, to, subject, html) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({ from: "Shelf <hello@shelf.is>", to, subject, html: appendUnsubscribeLink(html, to) })
  });
  if (!res.ok) {
    console.error("Failed to send group email", await res.text());
    return { sent: false };
  }
  return { sent: true };
}
async function tellInvited(api, invitation, group, inviter) {
  const to = invitation.invited_email;
  const name = personName(inviter.full_name, inviter.email);
  await api.asServiceRole.entities.Notification.create({
    recipient_email: to,
    type: "group_invite",
    title: "Group invitation",
    message: `${name} invited you to join ${group.name}.`,
    read: false
  }).catch((e) => console.error("group_invite notification", e.message));
  const alerted = await sendAlert(api, to, "group_invite", [name, group.name, invitation.id], { key: `group_invite:${invitation.id}` });
  if (!await alsoEmail(api, to, alerted)) return !!alerted;
  const { sent } = await sendGroupInviteEmail(api, {
    to,
    groupName: group.name,
    inviterName: name,
    inviterEmail: inviter.email,
    token: invitation.token,
    alerted
  }).catch((e) => (console.error("Group invite email failed", e?.message), { sent: false }));
  return sent || !!alerted;
}
async function sendGroupAddedEmail(api, { to, group, adder, alerted, total, ask, goal }) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || await shouldSkipEmail(api, to, "transactional")) return { sent: false };
  const { t, tn, subjectLine, renderEmail } = emailKit(await emailLang(api, to, adder.email));
  const name = personName(adder.full_name, adder.email, t);
  const html = renderEmail({
    appUrl: APP_URL(),
    preheader: t("People in a group can see each other's books."),
    eyebrow: t("Your groups"),
    heading: t("You're in {groupName}", { groupName: group.name }),
    bodyHtml: paragraph(t("{name} added you to {groupName}, a private lending group on Shelf.", { name: esc(name), groupName: strong(group.name) })) + paragraph(t("People in a group can see each other's books, so you can borrow theirs and they can ask for yours.")) + paragraph([
      goal ? t("{joined} of {goal} friends are in. When they all are, the group opens and you can borrow from each other.", goal) : total ? tn(total, "There's {count} book you can borrow.", "There are {count} books you can borrow.") : t("Nobody has added books yet, so you can be the first."),
      ask && link(goal ? t("Add 5 of your books, so they're ready.") : total ? t("Scan 5 of your books and help the group grow.") : t("Scan 5 of your books and get the group started."), `${APP_URL()}/dashboard?tab=my-library`)
    ].filter(Boolean).join(" ")),
    cta: { label: t("Open the group"), url: `${APP_URL()}/groups/${group.id}` },
    afterCtaHtml: paragraph(t("Don't want to be in it? You can leave at any time under Members on the group's page."), { muted: true, small: true, margin: "16px 0 0" }),
    footerNote: channelNote(t, alerted)
  });
  return sendGroupEmail(apiKey, to, subjectLine(t("{name} added you to {groupName} on Shelf", { name, groupName: group.name })), html);
}
async function tellAdded(api, membership, group, adder) {
  const to = membership.user_email;
  const name = personName(adder.full_name, adder.email);
  await api.asServiceRole.entities.Notification.create({
    recipient_email: to,
    type: "group_added",
    title: "You're in a new group",
    message: `${name} added you to ${group.name}. People in a group can see each other's books.`,
    group_id: group.id,
    read: false
  }).catch((e) => console.error("group_added notification", e.message));
  const [goal, books, own] = await Promise.all([
    goalOf(api.asServiceRole.entities, group.id),
    groupSharedBooks(api, group.id),
    api.asServiceRole.entities.Book.filter({ owner_email: to }, null, 1)
  ]);
  const total = books.filter((b) => b.status === "available" && normEmail(b.owner_email) !== normEmail(to)).length;
  const ask = !own.length;
  const alerted = await sendAlert(api, to, "group_added", [name, group.name, membership.id], {
    key: `group_added:${membership.id}`,
    recent: { kind: "group_added_books", values: (lang) => [name, group.name, membership.id, (goal ? [notOpenYet(lang, goal), ask && askToStart(lang)] : [booksToBorrow(lang, total), ask && askForBooks(lang, total)]).filter(Boolean).join(" ")] }
  });
  if (!await alsoEmail(api, to, alerted)) return !!alerted;
  const { sent } = await sendGroupAddedEmail(api, { to, group, adder, alerted, total, ask, goal }).catch((e) => (console.error("Group added email failed", e?.message), { sent: false }));
  return sent || !!alerted;
}
export {
  activeMembership,
  adminCount,
  adminMembership,
  groupSharedBooks,
  groupSharingOn,
  inviteUrl,
  newToken,
  normEmail,
  personName,
  publicEmail,
  publicName,
  sendGroupEmail,
  sendGroupInviteEmail,
  tellAdded,
  tellInvited,
  upsertActiveMember
};
