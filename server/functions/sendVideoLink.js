// Generated from functions/sendVideoLink.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { say } from "../agent/lang.js";
import { canSendNow, placesOf } from "../shared/shabbat.js";
import { owedVideo, watchUrl } from "../shared/video.js";
import { sendAlert } from "../shared/whatsappAlerts.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = /* @__PURE__ */ new Date();
    let sent = 0;
    for (const user of await owedVideo(entities, now)) {
      try {
        if (!canSendNow(await placesOf(entities, user.email), now)) continue;
        const alerted = await sendAlert(api, user.email, "how_it_works", [], {
          key: `how_it_works:${user.id}`,
          recentText: (lang) => say(lang, "When you joined, I forgot to show you how Shelf works. Watch our 1-minute video: {url}", { url: watchUrl(lang) })
        });
        if (!alerted) continue;
        await entities.User.update(user.id, { video_due: null });
        if (alerted === true) sent++;
      } catch (e) {
        console.error("video link", e.message);
      }
    }
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
