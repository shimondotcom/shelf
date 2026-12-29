import { createClientFromRequest } from '../server/client.js';
import { askToJoin, groupsToFind } from "./shared/findGroups.ts";

const NO = {
  closed: [403, 'This group is not accepting new members right now.'],
  no_words: [400, 'Write a line about yourself, so the admins know who you are.'],
  too_many: [429, "You've asked to join a lot of groups today. Please try again tomorrow."],
};

// The groups people can find, for the Groups page.
//   list -> { groups }   ask (group_id, message) -> { status: 'pending' | 'member' }
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { entities } = api.asServiceRole;
    const { action = 'list', group_id, message } = await req.json();

    if (action === 'ask') {
      const group = await entities.LendingGroup.get(String(group_id || '')).catch(() => null);
      const { status } = group ? await askToJoin(api, user, group, message, { found: true }) : { status: 'closed' };
      if (NO[status]) return Response.json({ error: NO[status][1] }, { status: NO[status][0] });
      return Response.json({ status });
    }
    return Response.json({ groups: await groupsToFind(entities, user) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
