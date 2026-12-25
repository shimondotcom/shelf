// Invite-only Shelf: who gets in, and the invites people have to give.
//
// Off unless INVITE_ONLY_SINCE is set (src/lib/inviteOnly.js has that rule). While it's on:
//   - a personal invite (link or email) lets in INVITES new people. Connecting with someone
//     who is already in is free, and admins have no limit.
//   - an admin can refill people's invites back to INVITES (manageInvites).
//   - joining a group lets someone in without using up anyone's invites.
//   - everyone else waits. Their account exists, but Dewey and the website's functions only
//     tell them they're on the waitlist (server/client.js), until an admin lets them in.
//
// Kept in users.extra: let_in_at, let_in_how ("friend", "group" or "admin"), let_in_by (the
// id of the friend whose invite it was, which is how used invites are counted), invited_code
// (the link they tried when its owner had none left), invites_added (from refills).
//
// `entities` is a service-role entity client.
import { INVITES, isInviteOnly, isWaiting } from "../../src/lib/inviteOnly.js";

const since = () => process.env.INVITE_ONLY_SINCE; // also read where the Deno.env stand-in (server/client.js) is not loaded
export const inviteOnly = () => isInviteOnly(since());
export const waiting = (user) => isWaiting(user, since());

const low = (email) => String(email || "").trim().toLowerCase();
const usedBy = async (entities, user) => (await entities.User.filter({ let_in_by: user.id })).length;

// How many invites are left from what was used. null: no limit.
export const leftOf = (user, used) =>
  (!inviteOnly() || user.role === "admin" ? null : Math.max(0, INVITES + (user.invites_added || 0) - used));

export async function invitesLeft(entities, user) {
  if (leftOf(user, 0) === null) return null;
  const [fresh, used] = await Promise.all([entities.User.get(user.id), usedBy(entities, user)]);
  return leftOf(fresh, used);
}

// `user` may have been read before they were let in, by a message sent just before this one.
export const stillWaiting = async (entities, user) => waiting(user) && waiting(await entities.User.get(user.id));

export const letIn = (entities, user, how, by = null) =>
  entities.User.update(user.id, { let_in_at: new Date().toISOString(), let_in_how: how, let_in_by: by, invited_code: null });

// Returns whether the person is in now.
export async function letInByFriend(entities, user, friend) {
  if (!(await stillWaiting(entities, user))) return true;
  if (friend.disabled || waiting(friend) || (await invitesLeft(entities, friend)) === 0) return false;
  await letIn(entities, user, "friend", friend.id);
  return true;
}

export async function letInByGroup(entities, email) {
  if (!inviteOnly()) return;
  const [user] = await entities.User.filter({ email: low(email) }, null, 1);
  if (waiting(user)) await letIn(entities, user, "group");
}

// Someone who was invited by email: by a group's admin, or by a friend who added them.
// They signed in with that address, so it's theirs.
export async function letInByEmail(entities, user) {
  const email = low(user.email);
  const [groups, requests] = await Promise.all([
    entities.GroupInvitation.filter({ invited_email: email, status: "pending" }),
    entities.Connection.filter({ recipient_email: { $regex: email } }, "created_date"),
  ]);
  if (groups.length) {
    await letInByGroup(entities, email);
    return true;
  }
  for (const r of requests) {
    if (low(r.recipient_email) !== email || !["pending", "accepted"].includes(r.status)) continue;
    const [friend] = await entities.User.filter({ email: low(r.requester_email) }, null, 1);
    if (friend && (await letInByFriend(entities, user, friend))) return true;
  }
  return false;
}

// Back to INVITES for whoever has fewer. Returns whether anything changed.
export async function refill(entities, user, used) {
  const left = leftOf(user, used);
  if (left === null || left >= INVITES || waiting(user)) return false;
  await entities.User.update(user.id, { invites_added: used });
  return true;
}

// A WhatsApp-only account was joined into a web one (server/agent/link.js), and `from` is gone.
export async function carryOver(entities, from, toId) {
  const to = await entities.User.get(toId);
  if (!waiting(from) && waiting(to)) await letIn(entities, to, from.let_in_how || "friend", from.let_in_by || null);
  if ((from.invites_added || 0) > (to.invites_added || 0)) await entities.User.update(to.id, { invites_added: from.invites_added });
  for (const u of await entities.User.filter({ let_in_by: from.id })) await entities.User.update(u.id, { let_in_by: to.id });
}
