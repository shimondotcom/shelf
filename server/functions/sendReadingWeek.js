// Generated from functions/sendReadingWeek.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { weekLines } from "../agent/week.js";
import { listReading } from "../shared/reading.js";
import { weekDay } from "../shared/nudges.js";
import { sendAlert } from "../shared/whatsappAlerts.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const db = api.asServiceRole.entities;
    const now = /* @__PURE__ */ new Date();
    let sent = 0;
    const people = await db.User.filter({ reading_week: { $exists: true } }, "created_date", 5e3);
    for (const user of people) {
      const day = user.disabled || !user.reading_week?.zone ? null : weekDay(user.reading_week.zone, now);
      if (!day) continue;
      try {
        const { week, streak } = await listReading(db, user, now);
        if (!week.days) continue;
        const ok = await sendAlert(api, user.email, "reading_week", [week.pages, week.days, week.books], {
          key: `reading_week:${user.id}:${day}`,
          asked: true,
          recentText: (lang) => weekLines(week, streak, lang)
        });
        if (ok === true) sent++;
      } catch (e) {
        console.error("reading week", e.message);
      }
    }
    return Response.json({ sent, people: people.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
