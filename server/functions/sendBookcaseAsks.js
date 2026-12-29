// Generated from functions/sendBookcaseAsks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { askAbout } from "../agent/bookcaseAsk.js";
import { readState } from "../shared/adminUpdates.js";
import { aboutOf, ASKS_A_DAY, BUCKET } from "../shared/bookcaseReports.js";
import { photoLink } from "../shared/handoverPhoto.js";
import { canSendNow, placesOf } from "../shared/shabbat.js";
import { sendAlert } from "../shared/whatsappAlerts.js";
const DAY = 24 * 60 * 60 * 1e3;
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = /* @__PURE__ */ new Date();
    const [waiting, lately] = await Promise.all([
      entities.BookcaseReport.filter({ status: "waiting", asked_at: null }, "created_date", 1),
      entities.BookcaseReport.filter({ asked_at: { $gte: new Date(now.getTime() - DAY).toISOString() } })
    ]);
    const [report] = waiting;
    if (!report || lately.length >= ASKS_A_DAY) return Response.json({ sent: 0 });
    const about = await aboutOf(api, report);
    const url = report.photo_path ? await photoLink(admin.storage.from(BUCKET), report.photo_path) : null;
    let sent = 0;
    for (const person of await entities.User.filter({ role: "admin" })) {
      try {
        if ((await readState(entities, person))?.off || !canSendNow(await placesOf(entities, person.email), now)) continue;
        const ok = await sendAlert(api, person.email, "bookcase_ask", (lang) => [askAbout(report, about, lang), report.id], {
          key: `bookcase_ask:${report.id}:${person.id}`,
          photo: url && { url, text: (lang) => lang === "he" ? "\u{1F4F7} \u05D6\u05D0\u05EA \u05D4\u05EA\u05DE\u05D5\u05E0\u05D4." : "\u{1F4F7} This is the photo." }
        });
        if (ok) sent++;
      } catch (e) {
        console.error("bookcase asks", e.message);
      }
    }
    if (sent) await entities.BookcaseReport.update(report.id, { asked_at: now.toISOString() });
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
