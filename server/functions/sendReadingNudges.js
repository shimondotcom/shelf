// Generated from functions/sendReadingNudges.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { say } from "../agent/lang.js";
import { listReading } from "../shared/reading.js";
import { missedSince, nudgeDay } from "../shared/nudges.js";
import { sendAlert } from "../shared/whatsappAlerts.js";
import { onShabbat } from "../shared/shabbat.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const db = api.asServiceRole.entities;
    const now = /* @__PURE__ */ new Date();
    let sent = 0;
    const people = await db.User.filter({ reading_nudge: { $exists: true } }, "created_date", 5e3);
    for (const user of people) {
      const nudge = user.reading_nudge;
      if (user.disabled || !nudge?.zone) continue;
      try {
        if (!nudgeDay({ ...nudge, missed: 0 }, null, now)) continue;
        if (await onShabbat(db, user.email, now)) continue;
        const { reading: [book], streak, last_day } = await listReading(db, user, now);
        const day = nudgeDay(nudge, last_day, now);
        if (!book || !day) continue;
        const title = book.title.split(":")[0].trim();
        const ok = await sendAlert(api, user.email, "reading_nudge", [title], {
          key: `reading_nudge:${user.id}:${day}`,
          asked: true,
          recentText: (lang) => [
            say(lang, "\u{1F4D6} Time to read {title} for 5 minutes. Then tell me what page you get to.", { title }),
            book.page && say(lang, "You're on page {page}.", { page: book.page }),
            streak > 1 && say(lang, "\u{1F525} {count} days in a row.", { count: streak })
          ].filter(Boolean).join("\n")
        });
        if (ok !== true) continue;
        sent++;
        const { agent_state: state = {}, reading_nudge: latest } = await db.User.get(user.id);
        const busy = state.offer || state.task || state.pending?.length;
        await db.User.update(user.id, {
          ...latest && { reading_nudge: { ...latest, last: day, missed: missedSince(nudge, last_day) + 1 } },
          ...!busy && { agent_state: { ...state, reading: { id: book.id, book_id: book.book_id, ask: "page", challenge: true, at: now.getTime() } } }
        });
      } catch (e) {
        console.error("reading nudge", e.message);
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
