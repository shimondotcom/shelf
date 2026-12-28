// Generated from functions/sendAfterShabbat.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest, invokeFunction } from "../client.js";
import { canSendNow, keptReminders, placesOf } from "../shared/shabbat.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = /* @__PURE__ */ new Date();
    const done = /* @__PURE__ */ new Set();
    let sent = 0;
    let waiting = 0;
    for (const row of await keptReminders(entities)) {
      try {
        const { at, lender, ...body } = row.payload;
        const old = now.getTime() - new Date(at).getTime() > 5 * 24 * 60 * 60 * 1e3;
        if (!old && !canSendNow(await placesOf(entities, row.recipient_email), now)) {
          waiting++;
          continue;
        }
        await entities.NotificationQueue.update(row.id, { status: "processed", processed_at: now.toISOString() });
        const key = [row.recipient_email, row.event_type, body.book_id || body.request_id || at.slice(0, 10)].join();
        if (old || done.has(key)) continue;
        done.add(key);
        if (lender) await invokeFunction(row.event_type, body, { actorEmail: lender });
        else await invokeFunction(row.event_type, { only: row.recipient_email, at });
        sent++;
      } catch (e) {
        console.error("after shabbat", row.event_type, e.message);
      }
    }
    return Response.json({ sent, waiting });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
