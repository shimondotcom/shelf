import { createClientFromRequest } from '../server/client.js';
import { updateLine, updateText } from '../server/agent/adminUpdates.js';
import { WEEK, byPerson, happened, readState, saveState, sentAfter, updateDue } from "./shared/adminUpdates.ts";
import { normEmail } from "./shared/groups.ts";
import { zoneOf } from "./shared/nudges.ts";
import { canSendNow, placesOf } from "./shared/shabbat.ts";
import { alertContact, sendAlert } from "./shared/whatsappAlerts.ts";

// Every 5 minutes: Dewey tells admins on WhatsApp what's new on Shelf. When: shared/adminUpdates.ts.
// Not on Shabbat or at night; it's told afterwards.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = new Date();
    let rows = null;
    let sent = 0;
    for (const admin of await entities.User.filter({ role: 'admin' })) {
      try {
        const state = await readState(entities, admin);
        if (state?.off) continue;
        const contact = await alertContact(api, admin.email);
        if (!contact) continue;
        // The first time: from now on, not everything there ever was.
        if (!state) { await saveState(entities, admin, { until: now.toISOString() }); continue; }

        if (!rows) {
          const query = { created_date: { $gte: new Date(now.getTime() - WEEK).toISOString() } };
          const [users, books, requests, groups] = await Promise.all(
            ['User', 'Book', 'LendingRequest', 'LendingGroup'].map((name) => entities[name].filter(query)));
          rows = { users, books, requests, groups };
        }
        const events = happened(rows, admin);
        const fresh = events.filter((e) => new Date(e.at) > new Date(state.until));
        const zone = zoneOf({ ...admin, phone_number: contact.address.replace('whatsapp:', '') });
        const due = updateDue(fresh, { events, sent: state.sent, zone, now });
        if (!due || !canSendNow(await placesOf(entities, admin.email), now)) continue;

        const users = await entities.User.filter({ email: { $in: [...new Set(fresh.map((e) => e.email))] } });
        const people = byPerson(fresh, (email) => users.find((u) => normEmail(u.email) === email)?.full_name);
        // Only to the millisecond, like new Date() above, so what was told isn't told again.
        const until = new Date(new Date(fresh.at(-1).at).getTime() + 1).toISOString();
        const alerted = await sendAlert(api, admin.email, 'admin_update', (lang) => [updateLine(people, lang)], {
          key: `admin_update:${admin.id}:${until}`,
          recentText: (lang) => updateText(people, lang, { summary: due === 'summary', hint: !state.hinted }),
        });
        if (!alerted) continue; // the next run tries again
        await saveState(entities, admin, { ...state, until, hinted: true, ...(due === 'now' && { sent: sentAfter(state.sent, zone, now) }) });
        sent++;
      } catch (e) {
        console.error('admin updates', e.message);
      }
    }
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
