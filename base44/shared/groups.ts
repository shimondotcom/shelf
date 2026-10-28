// Shared helpers for private lending groups.
// Group membership, join requests and invitations are all written server-side
// with the service-role client, so every authorization decision lives here and
// in the functions that import it.

const APP_URL = () => (Deno.env.get("BASE44_APP_URL") || "https://shelf.is").replace(/\/+$/, "");

export const normEmail = (email) => (email || "").trim().toLowerCase();

export function newToken() {
  return crypto.randomUUID().replace(/-/g, "");
}

// Active membership for a group, or null. The single gate every group action uses.
export async function activeMembership(base44, groupId, email) {
  if (!groupId || !email) return null;
  const rows = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    user_email: normEmail(email),
    status: "active",
  });
  return rows[0] || null;
}

// Active *admin* membership, or null. Used to authorize group management.
export async function adminMembership(base44, groupId, email) {
  const membership = await activeMembership(base44, groupId, email);
  return membership && membership.role === "admin" ? membership : null;
}

export async function adminCount(base44, groupId) {
  const rows = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: groupId,
    role: "admin",
    status: "active",
  });
  return rows.length;
}

// Join a group, reusing a previous (e.g. removed) membership row when one exists
// so a person never accumulates duplicate memberships for the same group.
export async function upsertActiveMember(base44, { group, email, name, role = "member", joinMethod, invitedBy = null }) {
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
    joined_at: new Date().toISOString(),
  };
  const existing = await base44.asServiceRole.entities.GroupMembership.filter({
    group_id: group.id,
    user_email: normalized,
  });
  if (existing[0]) {
    return await base44.asServiceRole.entities.GroupMembership.update(existing[0].id, data);
  }
  return await base44.asServiceRole.entities.GroupMembership.create(data);
}

// The link an invited person clicks. Reaching it only offers a join request;
// admins still approve.
export const inviteUrl = (token) => `${APP_URL()}/group-invite/${token}`;

export async function sendGroupInviteEmail({ to, groupName, inviterName, token }) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey || !to) return { sent: false };

  const link = inviteUrl(token);
  const html = `
    <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #2b2018;">
      <h2 style="font-family: Georgia, serif; color: #7a3b1a;">📚 You're invited to ${groupName}</h2>
      <p>${inviterName || "A Shelf member"} invited you to join <strong>${groupName}</strong>, a private lending group on Shelf.</p>
      <p>Members share books with each other, so you can borrow from people in your community without adding them one by one.</p>
      <p><a href="${link}" style="display:inline-block; background:#7a3b1a; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none;">Review the invitation</a></p>
      <p style="color:#8a7a6a; font-size:13px;">If you don't have a Shelf account yet, signing up takes a minute and this invitation will be waiting.</p>
      <p style="color:#8a7a6a; font-size:13px; margin-top:24px;">— Shelf</p>
    </div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: "Shelf <hello@shelf.is>",
      to,
      subject: `You're invited to join ${groupName} on Shelf`,
      html,
    }),
  });
  if (!res.ok) {
    console.error("Failed to send group invite email", await res.text());
    return { sent: false };
  }
  return { sent: true };
}