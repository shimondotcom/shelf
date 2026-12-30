import { createClientFromRequest } from '../server/client.js';
import { askFix } from '../server/agent/bookFix.js';
import { signInLink } from '../server/agent/identity.js';
import { alertContact, sendAlert } from "./shared/whatsappAlerts.ts";

// Every five minutes: a message written by hand to someone whose books Dewey got wrong
// (users.extra.book_fix, server/agent/bookFix.js), or something else he owed them (`text` alone, with
// no books in it), once. It says what is and isn't on their shelf,
// so it only goes out when nothing there has changed since it was written. Only within the 24
// hours after their last message. Each message has its own key (`checked`), so someone can get another one later.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    let sent = 0;
    for (const user of await entities.User.filter({ book_fix: { $ne: null } })) {
      try {
        const fix = user.book_fix;
        if (user.disabled || new Date(fix.due) > new Date()) continue;
        const contact = await alertContact(api, user.email);
        const wrote = new Date(contact?.last_inbound_at || 0).getTime();
        const books = await entities.Book.filter({ owner_email: user.email });
        const changed = wrote > new Date(fix.checked).getTime() || (fix.remove && !books.some((b) => b.id === fix.remove.id)) || books.some((b) => new Date(b.created_date) > new Date(fix.checked));
        if (!contact || changed || Date.now() - wrote > 23 * 60 * 60 * 1000) {
          console.error('book fix: not sent, something changed', user.id);
          continue;
        }
        // {link}: the way into their own shelf. It signs them in, so it's made here and kept nowhere.
        const text = fix.text.includes('{link}') ? fix.text.replace('{link}', await signInLink(user)) : fix.text;
        const alerted = await sendAlert(api, user.email, 'book_fix', [], { key: `book_fix:${user.id}:${fix.checked}`, recentText: () => text });
        if (!alerted) continue;
        const { agent_state } = await entities.User.get(user.id); // they may have written meanwhile
        const asks = fix.remove || fix.add?.length;
        await entities.User.update(user.id, { book_fix: null, ...(asks && { agent_state: { ...agent_state, book_fix: askFix(fix, Date.now()) } }) });
        if (alerted === true) sent++;
      } catch (e) {
        console.error('book fix', e.message);
      }
    }
    return Response.json({ sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
