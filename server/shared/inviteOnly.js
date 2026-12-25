import { INVITES, isInviteOnly, isWaiting } from "../../src/lib/inviteOnly.js";
const since = () => process.env.INVITE_ONLY_SINCE;
const inviteOnly = () => isInviteOnly(since());
const waiting = (user) => isWaiting(user, since());
const low = (email) => String(email || "").trim().toLowerCase();
const usedBy = async (entities, user) => (await entities.User.filter({ let_in_by: user.id })).length;
const leftOf = (user, used) => !inviteOnly() || user.role === "admin" ? null : Math.max(0, INVITES + (user.invites_added || 0) - used);
async function invitesLeft(entities, user) {
  if (leftOf(user, 0) === null) return null;
  const [fresh, used] = await Promise.all([entities.User.get(user.id), usedBy(entities, user)]);
  return leftOf(fresh, used);
}
const stillWaiting = async (entities, user) => waiting(user) && waiting(await entities.User.get(user.id));
const letIn = (entities, user, how, by = null) => entities.User.update(user.id, { let_in_at: (/* @__PURE__ */ new Date()).toISOString(), let_in_how: how, let_in_by: by, invited_code: null });
async function letInByFriend(entities, user, friend) {
  if (!await stillWaiting(entities, user)) return true;
  if (friend.disabled || waiting(friend) || await invitesLeft(entities, friend) === 0) return false;
  await letIn(entities, user, "friend", friend.id);
  return true;
}
async function letInByGroup(entities, email) {
  if (!inviteOnly()) return;
  const [user] = await entities.User.filter({ email: low(email) }, null, 1);
  if (waiting(user)) await letIn(entities, user, "group");
}
async function letInByEmail(entities, user) {
  const email = low(user.email);
  const [groups, requests] = await Promise.all([
    entities.GroupInvitation.filter({ invited_email: email, status: "pending" }),
    entities.Connection.filter({ recipient_email: { $regex: email } }, "created_date")
  ]);
  if (groups.length) {
    await letInByGroup(entities, email);
    return true;
  }
  for (const r of requests) {
    if (low(r.recipient_email) !== email || !["pending", "accepted"].includes(r.status)) continue;
    const [friend] = await entities.User.filter({ email: low(r.requester_email) }, null, 1);
    if (friend && await letInByFriend(entities, user, friend)) return true;
  }
  return false;
}
async function refill(entities, user, used) {
  const left = leftOf(user, used);
  if (left === null || left >= INVITES || waiting(user)) return false;
  await entities.User.update(user.id, { invites_added: used });
  return true;
}
async function carryOver(entities, from, toId) {
  const to = await entities.User.get(toId);
  if (!waiting(from) && waiting(to)) await letIn(entities, to, from.let_in_how || "friend", from.let_in_by || null);
  if ((from.invites_added || 0) > (to.invites_added || 0)) await entities.User.update(to.id, { invites_added: from.invites_added });
  for (const u of await entities.User.filter({ let_in_by: from.id })) await entities.User.update(u.id, { let_in_by: to.id });
}
export {
  carryOver,
  inviteOnly,
  invitesLeft,
  leftOf,
  letIn,
  letInByEmail,
  letInByFriend,
  letInByGroup,
  refill,
  stillWaiting,
  waiting
};
