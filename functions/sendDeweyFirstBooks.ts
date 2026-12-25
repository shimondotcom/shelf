import { createClientFromRequest } from '../server/client.js';
import { say } from '../server/agent/lang.js';
import { hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { waiting } from "./shared/inviteOnly.ts";
import { canSendNow, onShabbat, placesOf } from "./shared/shabbat.ts";

const HOUR = 60 * 60 * 1000;

// One follow-up from Dewey to people who joined over WhatsApp but haven't added a book.
// It goes out within 24 hours of their last message, while Dewey may still write
// freely: Meta would treat a "come back" template as marketing. Runs twice a day
// (vercel.json), timed so everyone who joins gets one run in that window. Never on
// Shabbat or a holiday: an earlier run is for those for whom it has started by the usual one.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { WhatsappContact, Book, User } = api.asServiceRole.entities;
    const now = Date.now();
    const contacts = await WhatsappContact.filter({
      last_inbound_at: { $gte: new Date(now - 23.5 * HOUR).toISOString() },
      created_date: { $gte: new Date(now - 23.5 * HOUR).toISOString(), $lte: new Date(now - 2 * HOUR).toISOString() },
    });

    const usual = new Date(new Date(now).setUTCHours(15, 0, 0, 0));
    const early = now < usual.getTime();

    let sent = 0;
    for (const c of contacts) {
      if (c.stopped_at || hasInbox(c.user_email)) continue;
      if ((await Book.filter({ owner_email: c.user_email }, null, 1)).length) continue;
      if (waiting((await User.filter({ email: c.user_email }, null, 1))[0])) continue;
      const { entities } = api.asServiceRole;
      if (await onShabbat(entities, c.user_email)) continue;
      // The early run can be the middle of the night in America.
      if (early && !(await onShabbat(entities, c.user_email, usual) && canSendNow(await placesOf(entities, c.user_email)))) continue;
      const ok = await sendAlert(api, c.user_email, 'first_books', [], {
        key: `first_books:${c.address}`,
        text: (lang) => say(lang, 'Your shelf is still empty 📚 Lay a few books flat, front covers or backs showing, and send me a photo. I\'ll do the rest. This is the only time I\'ll remind you.'),
      });
      if (ok === true) sent++;
    }
    return Response.json({ sent, checked: contacts.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
