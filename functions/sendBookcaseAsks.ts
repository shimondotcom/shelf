import { admin, createClientFromRequest } from '../server/client.js';
import { askAbout } from '../server/agent/bookcaseAsk.js';
import { readState } from "./shared/adminUpdates.ts";
import { aboutOf, ASKS_A_DAY, BUCKET } from "./shared/bookcaseReports.ts";
import { photoLink } from "./shared/handoverPhoto.ts";
import { canSendNow, placesOf } from "./shared/shabbat.ts";
import { sendAlert } from "./shared/whatsappAlerts.ts";

const DAY = 24 * 60 * 60 * 1000;

// Every 5 minutes: Dewey asks the admins about a street bookcase the AI couldn't decide on, or one
// someone says is gone. One at a time, each once, not on Shabbat or at night, and not after "stop
// updates". The admin page has them all.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = new Date();
    const [waiting, lately] = await Promise.all([
      entities.BookcaseReport.filter({ status: 'waiting', asked_at: null }, 'created_date', 1),
      entities.BookcaseReport.filter({ asked_at: { $gte: new Date(now.getTime() - DAY).toISOString() } }),
    ]);
    const [report] = waiting;
    if (!report || lately.length >= ASKS_A_DAY) return Response.json({ sent: 0 });
    const about = await aboutOf(api, report);
    const url = report.photo_path ? await photoLink(admin.storage.from(BUCKET), report.photo_path) : null;
    let sent = 0;
    for (const person of await entities.User.filter({ role: 'admin' })) {
      try {
        if ((await readState(entities, person))?.off || !canSendNow(await placesOf(entities, person.email), now)) continue;
        const ok = await sendAlert(api, person.email, 'bookcase_ask', (lang) => [askAbout(report, about, lang), report.id], {
          key: `bookcase_ask:${report.id}:${person.id}`, photo: url && { url, text: (lang) => (lang === 'he' ? '📷 זאת התמונה.' : '📷 This is the photo.') },
        });
        if (ok) sent++;
      } catch (e) {
        console.error('bookcase asks', e.message);
      }
    }
    // Not sent to anyone: the next run tries again.
    if (sent) await entities.BookcaseReport.update(report.id, { asked_at: now.toISOString() });
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
