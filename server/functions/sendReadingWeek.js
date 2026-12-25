// Generated from functions/sendReadingWeek.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { weekLines } from "../agent/week.js";
import { listReading } from "../shared/reading.js";
import { weekDay } from "../shared/nudges.js";
import { alertChannel, sendAlert } from "../shared/whatsappAlerts.js";
import { markTold, loadNews, newBooksOn, pendingNews, wantsNews } from "../shared/newBooks.js";
import { newBooksList, newBooksText } from "../agent/newBooks.js";
import { reminderRun } from "../shared/shabbat.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, "sendReadingWeek");
    const db = api.asServiceRole.entities;
    const now = /* @__PURE__ */ new Date();
    let sent = 0;
    const people = await db.User.filter({ reading_week: { $exists: true } }, "created_date", 5e3);
    for (const user of people) {
      const day = user.disabled || !user.reading_week?.zone ? null : weekDay(user.reading_week.zone, run.now);
      if (!day) continue;
      try {
        const { week, streak } = await listReading(db, user, now);
        if (!week.days || await run.skip(user.email)) continue;
        const values = [week.pages, week.days, week.books];
        const options = { key: `reading_week:${user.id}:${day}`, asked: true };
        const events = newBooksOn() && alertChannel(user) !== "email" ? await pendingNews(db, { recipient_email: user.email.toLowerCase() }) : [];
        const books = events.length && await wantsNews(api, user.email, user) ? await (await loadNews(db, events))(user.email) : [];
        let ok = books.length > 0 && await sendAlert(api, user.email, "reading_week_books", (lang) => [...values, newBooksList(books, lang)], {
          ...options,
          recentText: (lang) => `${weekLines(week, streak, lang)}

${newBooksText(books, lang)}`
        });
        if (ok === true) await markTold(db, events);
        ok ||= await sendAlert(api, user.email, "reading_week", values, { ...options, recentText: (lang) => weekLines(week, streak, lang) });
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
