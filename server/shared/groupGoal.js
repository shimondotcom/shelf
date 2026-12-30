const GOAL = 5;
const OPENED = "group_opened";
const normal = (email) => (email || "").trim().toLowerCase();
const isClosed = (group) => !!group?.goal && !group.opened_at;
function progress(group, members) {
  if (!isClosed(group)) return null;
  const joined = Math.min(Math.max(members - 1, 0), group.goal);
  return { goal: group.goal, joined, left: group.goal - joined };
}
async function goalOf(entities, groupId) {
  const [group] = await entities.LendingGroup.filter({ id: groupId }, null, 1);
  if (!isClosed(group)) return null;
  return progress(group, (await entities.GroupMembership.filter({ group_id: groupId, status: "active" })).length);
}
async function closedGroups(entities) {
  return new Set((await entities.LendingGroup.filter({ goal: { $ne: null } })).filter(isClosed).map((g) => g.id));
}
async function openIfReady(entities, groupId, newcomer) {
  try {
    const [group] = await entities.LendingGroup.filter({ id: groupId }, null, 1);
    if (!isClosed(group)) return false;
    const members = await entities.GroupMembership.filter({ group_id: groupId, status: "active" });
    if (progress(group, members.length).left) return false;
    await entities.LendingGroup.update(groupId, { opened_at: (/* @__PURE__ */ new Date()).toISOString() });
    await Promise.all(members.filter((m) => normal(m.user_email) !== normal(newcomer)).map(async (m) => {
      try {
        await entities.NotificationQueue.create({
          id: `${OPENED}:${m.id}`,
          category: OPENED,
          event_type: OPENED,
          status: "pending",
          recipient_email: normal(m.user_email),
          payload: { group_id: groupId }
        });
        await entities.Notification.create({
          recipient_email: m.user_email,
          type: OPENED,
          title: "Your group is open",
          message: `${group.goal} friends joined ${group.name}. You can all borrow each other's books now.`,
          group_id: groupId,
          read: false
        });
      } catch (e) {
        if (!/duplicate key/i.test(e.message)) console.error("group_opened", e.message);
      }
    }));
    return true;
  } catch (e) {
    console.error("openIfReady", e.message);
    return false;
  }
}
export {
  GOAL,
  OPENED,
  closedGroups,
  goalOf,
  isClosed,
  openIfReady,
  progress
};
