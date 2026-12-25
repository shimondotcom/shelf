import { createClientFromRequest } from '../server/client.js';
import { weekLines } from '../server/agent/week.js';
import { listReading } from "./shared/reading.ts";
import { weekDay } from "./shared/nudges.ts";
import { sendAlert } from "./shared/whatsappAlerts.ts";

// Runs every half hour from Sunday to Monday (UTC): how much someone read this week, at 6 pm on
// Sunday where they are, to people who said yes to it. Nothing after a week without reading.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const db = api.asServiceRole.entities;
    const now = new Date();
    let sent = 0;
    const people = await db.User.filter({ reading_week: { $exists: true } }, 'created_date', 5000);
    for (const user of people) {
      const day = user.disabled || !user.reading_week?.zone ? null : weekDay(user.reading_week.zone, now);
      if (!day) continue;
      try {
        const { week, streak } = await listReading(db, user, now);
        if (!week.days) continue;
        const ok = await sendAlert(api, user.email, 'reading_week', [week.pages, week.days, week.books], {
          key: `reading_week:${user.id}:${day}`,
          asked: true,
          recentText: (lang) => weekLines(week, streak, lang),
        });
        if (ok === true) sent++;
      } catch (e) {
        console.error('reading week', e.message);
      }
    }
    return Response.json({ sent, people: people.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
