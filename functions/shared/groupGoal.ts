// A new group opens when five friends of whoever started it have joined (Shimon, 30 December
// 2026). Until then its members see who is in it and which books are waiting, add books and
// invite others, but nobody can borrow through the group. Once open it stays open, also when
// people leave. Groups from before that day have no goal and were always open.
//
// In lending_groups.extra: `goal`, how many friends it takes, and `opened_at`.
export const GOAL = 5;
export const OPENED = "group_opened";

const normal = (email) => (email || "").trim().toLowerCase();

export const isClosed = (group) => !!group?.goal && !group.opened_at;

// members: how many are in it, with whoever started it. -> null when it's open
export function progress(group, members) {
  if (!isClosed(group)) return null;
  const joined = Math.min(Math.max(members - 1, 0), group.goal);
  return { goal: group.goal, joined, left: group.goal - joined };
}

// How far a group is, or null when it's open (or gone).
export async function goalOf(entities, groupId) {
  const [group] = await entities.LendingGroup.filter({ id: groupId }, null, 1);
  if (!isClosed(group)) return null;
  return progress(group, (await entities.GroupMembership.filter({ group_id: groupId, status: "active" })).length);
}

// The ids of all groups that aren't open yet.
export async function closedGroups(entities) {
  return new Set((await entities.LendingGroup.filter({ goal: { $ne: null } })).filter(isClosed).map((g) => g.id));
}

// Call after someone became a member. When they're the last one needed, the group opens and
// everyone else in it is told: on the website now, on WhatsApp or by email from the job
// (groupOpened.ts). Never throws: they are in the group either way.
export async function openIfReady(entities, groupId, newcomer) {
  try {
    const [group] = await entities.LendingGroup.filter({ id: groupId }, null, 1);
    if (!isClosed(group)) return false;
    const members = await entities.GroupMembership.filter({ group_id: groupId, status: "active" });
    if (progress(group, members.length).left) return false;
    await entities.LendingGroup.update(groupId, { opened_at: new Date().toISOString() });
    await Promise.all(members.filter((m) => normal(m.user_email) !== normal(newcomer)).map(async (m) => {
      try {
        // The id allows one per person, so two people joining at the same moment don't tell everyone twice.
        await entities.NotificationQueue.create({
          id: `${OPENED}:${m.id}`, category: OPENED, event_type: OPENED, status: "pending",
          recipient_email: normal(m.user_email), payload: { group_id: groupId },
        });
        await entities.Notification.create({
          recipient_email: m.user_email, type: OPENED, title: "Your group is open",
          message: `${group.goal} friends joined ${group.name}. You can all borrow each other's books now.`,
          group_id: groupId, read: false,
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
