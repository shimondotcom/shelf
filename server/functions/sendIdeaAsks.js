// Generated from functions/sendIdeaAsks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { readState } from "../shared/adminUpdates.js";
import { nextIdea } from "../shared/ideas.js";
import { canSendNow, placesOf } from "../shared/shabbat.js";
import { sendAlert } from "../shared/whatsappAlerts.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = /* @__PURE__ */ new Date();
    const idea = nextIdea(await entities.DeweyEvent.filter({ kind: "suggestion" }, "-created_date", 1e3), now);
    if (!idea) return Response.json({ sent: 0 });
    let sent = 0;
    for (const admin of await entities.User.filter({ role: "admin" })) {
      try {
        if ((await readState(entities, admin))?.off || !canSendNow(await placesOf(entities, admin.email), now)) continue;
        if (await sendAlert(api, admin.email, "idea_ask", [idea.wanted, idea.id], { key: `idea_ask:${idea.id}:${admin.id}` })) sent++;
      } catch (e) {
        console.error("idea asks", e.message);
      }
    }
    if (sent) await entities.DeweyEvent.update(idea.id, { idea: { asked_at: now.toISOString() } });
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
