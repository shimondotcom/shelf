import { createClientFromRequest } from '../server/client.js';
import { readState } from "./shared/adminUpdates.ts";
import { nextIdea } from "./shared/ideas.ts";
import { canSendNow, placesOf } from "./shared/shabbat.ts";
import { sendAlert } from "./shared/whatsappAlerts.ts";

// Every 5 minutes: when someone wants something Dewey can't do, he asks the admins whether to
// build it. One idea at a time, not on Shabbat or at night, and not after "stop updates".
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = new Date();
    const idea = nextIdea(await entities.DeweyEvent.filter({ kind: 'suggestion' }, '-created_date', 1000), now);
    if (!idea) return Response.json({ sent: 0 });
    let sent = 0;
    for (const admin of await entities.User.filter({ role: 'admin' })) {
      try {
        if ((await readState(entities, admin))?.off || !canSendNow(await placesOf(entities, admin.email), now)) continue;
        if (await sendAlert(api, admin.email, 'idea_ask', [idea.wanted, idea.id], { key: `idea_ask:${idea.id}:${admin.id}` })) sent++;
      } catch (e) {
        console.error('idea asks', e.message);
      }
    }
    // Not sent to anyone: the next run tries again.
    if (sent) await entities.DeweyEvent.update(idea.id, { idea: { asked_at: now.toISOString() } });
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
