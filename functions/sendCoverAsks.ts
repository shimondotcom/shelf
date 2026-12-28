import { createClientFromRequest } from '../server/client.js';
import { coverNames, coverRequest, toldAbout } from '../server/agent/coverAsk.js';
import { bareBooks, isTime } from "./shared/coverTexts.ts";
import { waiting } from "./shared/inviteOnly.ts";
import { canSendNow, placesOf } from "./shared/shabbat.ts";
import { alertContact, sendAlert } from "./shared/whatsappAlerts.ts";

// Every half hour: Dewey tells people which of their books have no cover and asks for a photo
// (functions/shared/coverTexts.ts). One text for all of them, on WhatsApp only, not at night or
// on Shabbat. A photo they send back is handled in server/agent/coverAsk.js.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const now = new Date();
    let sent = 0;
    for (const [email, books] of await bareBooks(entities)) {
      try {
        const [user] = await entities.User.filter({ email }, null, 1);
        if (!user || user.disabled || waiting(user) || user.agent_state?.underage) continue;
        const contact = await alertContact(api, email);
        if (!contact || !isTime(user, books, contact, now)) continue;
        if (!canSendNow(await placesOf(entities, email), now)) continue;
        const alerted = await sendAlert(api, email, books.length === 1 ? 'cover_missing' : 'covers_missing', (lang) => [coverNames(books, lang)], {
          key: `cover_missing:${user.id}:${books.at(-1).id}`,
          recentText: (lang) => coverRequest(books, lang),
        });
        if (!alerted) continue; // the template isn't approved yet, or never reaches US numbers
        const asked = now.toISOString();
        await Promise.all(books.map((b) => entities.Book.update(b.id, { cover_asked: asked })));
        // Read again: they may have written meanwhile.
        const { agent_state } = await entities.User.get(user.id);
        await entities.User.update(user.id, { covers_texted: asked, agent_state: toldAbout(agent_state || {}, books, now.getTime()) });
        if (alerted === true) sent++;
      } catch (e) {
        console.error('cover asks', e.message);
      }
    }
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
