import { renderEmail, paragraph, strong, esc } from "./emailLayout.js";
const APP_URL = () => (Deno.env.get("BASE44_APP_URL") || "https://shelf.is").replace(/\/+$/, "");
const normEmail = (email) => (email || "").trim().toLowerCase();
function newToken() {
  return crypto.randomUUID().replace(/-/g, "");
}
async function activeMembership(base44, groupId, email) {
  if (!groupId || !email) return null;
  const rows = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    user_email: normEmail(email),
    status: "active"
  });
  return rows[0] || null;
}
async function adminMembership(base44, groupId, email) {
  const membership = await activeMembership(base44, groupId, email);
  return membership && membership.role === "admin" ? membership : null;
}
async function adminCount(base44, groupId) {
  const rows = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    role: "admin",
    status: "active"
  });
  return rows.length;
}
async function upsertActiveMember(base44, { group, email, name, role = "member", joinMethod, invitedBy = null }) {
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
    joined_at: (/* @__PURE__ */ new Date()).toISOString()
  };
  const existing = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: group.id,
    user_email: normalized
  });
  if (existing[0]) {
    return await base44.asServiceRole.entities.GroupMembership.update(existing[0].id, data);
  }
  return await base44.asServiceRole.entities.GroupMembership.create(data);
}
const groupSharingOn = (user) => (user?.share_books_with_groups ?? true) !== false;
async function groupSharedBooks(base44, groupId) {
  const members = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    status: "active"
  });
  const emails = [...new Set(members.map((m) => normEmail(m.user_email)).filter(Boolean))];
  if (emails.length === 0) return [];
  const users = await base44.asServiceRole.entities.User.filter({ email: { $in: emails } });
  const optedOut = new Set(users.filter((u) => !groupSharingOn(u)).map((u) => normEmail(u.email)));
  const books = await base44.asServiceRole.entities.Book.filter({ owner_email: { $in: emails } });
  return books.filter((b) => b.status !== "personal" && !optedOut.has(normEmail(b.owner_email))).sort((a, b) => {
    if (a.status !== b.status) return a.status === "available" ? -1 : 1;
    return (a.title || "").localeCompare(b.title || "");
  });
}
const inviteUrl = (token) => `${APP_URL()}/group-invite/${token}`;
async function sendGroupInviteEmail({ to, groupName, inviterName, token }) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || !to) return { sent: false };
  const link = inviteUrl(token);
  const html = renderEmail({
    appUrl: APP_URL(),
    preheader: `${inviterName || "A Shelf member"} invited you to ${groupName}, a private lending group on Shelf.`,
    eyebrow: "Group invitation",
    heading: `You're invited to ${groupName}`,
    bodyHtml: paragraph(`${esc(inviterName || "A Shelf member")} invited you to join ${strong(groupName)}, a private lending group on Shelf.`) + paragraph(`Members share books with each other, so you can borrow from people in your community without adding them one by one.`),
    cta: { label: "Review the invitation", url: link },
    afterCtaHtml: paragraph(`If you don't have a Shelf account yet, signing up takes a minute and this invitation will be waiting.`, { muted: true, small: true, margin: "16px 0 0" })
  });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: "Shelf <hello@shelf.is>",
      to,
      subject: `You're invited to join ${groupName} on Shelf`,
      html
    })
  });
  if (!res.ok) {
    console.error("Failed to send group invite email", await res.text());
    return { sent: false };
  }
  return { sent: true };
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
  sendGroupInviteEmail,
  upsertActiveMember
};
