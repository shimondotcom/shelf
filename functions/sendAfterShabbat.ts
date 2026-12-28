import { createClientFromRequest, invokeFunction } from '../server/client.js';
import { canSendNow, keptReminders, placesOf } from "./shared/shabbat.ts";

// Runs every half hour: sends the reminders that were kept back on Shabbat and holidays
// (shared/shabbat.ts) to those for whom it's over. The job that kept one runs again for
// that person only, so a book returned meanwhile isn't mentioned.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = new Date();
    const done = new Set();
    let sent = 0;
    let waiting = 0;
    for (const row of await keptReminders(entities)) {
      try {
        const { at, lender, ...body } = row.payload;
        const old = now.getTime() - new Date(at).getTime() > 5 * 24 * 60 * 60 * 1000;
        if (!old && !canSendNow(await placesOf(entities, row.recipient_email), now)) { waiting++; continue; }
        // Marked first: better one lost than the same one every half hour.
        await entities.NotificationQueue.update(row.id, { status: 'processed', processed_at: now.toISOString() });
        const key = [row.recipient_email, row.event_type, body.book_id || body.request_id || at.slice(0, 10)].join();
        if (old || done.has(key)) continue;
        done.add(key);
        // The "Send Reminder" button runs as the lender who pressed it.
        if (lender) await invokeFunction(row.event_type, body, { actorEmail: lender });
        else await invokeFunction(row.event_type, { only: row.recipient_email, at });
        sent++;
      } catch (e) {
        console.error('after shabbat', row.event_type, e.message);
      }
    }
    return Response.json({ sent, waiting });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
