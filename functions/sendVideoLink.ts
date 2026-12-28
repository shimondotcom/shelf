import { createClientFromRequest } from '../server/client.js';
import { say } from '../server/agent/lang.js';
import { canSendNow, placesOf } from "./shared/shabbat.ts";
import { owedVideo, watchUrl } from "./shared/video.ts";
import { sendAlert } from "./shared/whatsappAlerts.ts";

// Every half hour: the video of how Shelf works, once, for the people picked for it (owedVideo).
// Not at night or on Shabbat. Whoever WhatsApp can't bring it to yet, because the template isn't
// approved or never reaches US numbers, gets it when they next write to Dewey.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = new Date();
    let sent = 0;
    for (const user of await owedVideo(entities, now)) {
      try {
        if (!canSendNow(await placesOf(entities, user.email), now)) continue;
        const alerted = await sendAlert(api, user.email, 'how_it_works', [], {
          key: `how_it_works:${user.id}`,
          recentText: (lang) => say(lang, 'When you joined, I forgot to show you how Shelf works. Watch our 1-minute video: {url}', { url: watchUrl(lang) }),
        });
        if (!alerted) continue;
        await entities.User.update(user.id, { video_due: null });
        if (alerted === true) sent++;
      } catch (e) {
        console.error('video link', e.message);
      }
    }
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
