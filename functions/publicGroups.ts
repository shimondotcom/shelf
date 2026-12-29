import { createClientFromRequest } from '../server/client.js';
import { joinPublicGroup, publicGroups } from "./shared/publicGroups.ts";

// The groups anyone can find and join, for the Groups page.
//   list -> { groups }   join (group_id) -> { group_id }
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { entities } = api.asServiceRole;
    const { action = 'list', group_id } = await req.json();

    if (action === 'join') {
      const r = await joinPublicGroup(entities, user, String(group_id || ''));
      if (r.kind !== 'group') return Response.json({ error: 'This group is not accepting new members right now.' }, { status: 403 });
      return Response.json({ group_id: r.id });
    }
    return Response.json({ groups: await publicGroups(entities, user) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
