import { createClientFromRequest } from '../server/client.js';
import { weekLines } from '../server/agent/week.js';
import { listReading } from "./shared/reading.ts";
import { weekDay } from "./shared/nudges.ts";
import { alertChannel, sendAlert } from "./shared/whatsappAlerts.ts";
import { markTold, loadNews, newBooksOn, pendingNews, wantsNews } from "./shared/newBooks.ts";
import { newBooksList, newBooksText } from '../server/agent/newBooks.js';
import { reminderRun } from "./shared/shabbat.ts";

// Runs every half hour from Sunday to Monday (UTC): how much someone read this week, at 6 pm on
// Sunday where they are, to people who said yes to it. Nothing after a week without reading.
// New books from friends and groups go in the same message, so they don't get another on Monday.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, 'sendReadingWeek');
    const db = api.asServiceRole.entities;
    const now = new Date();
    let sent = 0;
    const people = await db.User.filter({ reading_week: { $exists: true } }, 'created_date', 5000);
    for (const user of people) {
      const day = user.disabled || !user.reading_week?.zone ? null : weekDay(user.reading_week.zone, run.now);
      if (!day) continue;
      try {
        const { week, streak } = await listReading(db, user, now);
        if (!week.days || await run.skip(user.email)) continue;
        const values = [week.pages, week.days, week.books];
        const options = { key: `reading_week:${user.id}:${day}`, asked: true };
        const events = newBooksOn() && alertChannel(user) !== 'email' ? await pendingNews(db, { recipient_email: user.email.toLowerCase() }) : [];
        const books = events.length && await wantsNews(api, user.email, user) ? await (await loadNews(db, events))(user.email) : [];
        let ok = books.length > 0 && await sendAlert(api, user.email, 'reading_week_books', (lang) => [...values, newBooksList(books, lang)], {
          ...options,
          recentText: (lang) => `${weekLines(week, streak, lang)}\n\n${newBooksText(books, lang)}`,
        });
        if (ok === true) await markTold(db, events);
        // No new books, or that message couldn't go out: the reading on its own.
        ok ||= await sendAlert(api, user.email, 'reading_week', values, { ...options, recentText: (lang) => weekLines(week, streak, lang) });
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
