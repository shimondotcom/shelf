import { createClientFromRequest } from '../server/client.js';
import { decodeEmailToken } from "./shared/emailUnsubscribe.ts";

// Public unsubscribe handler — invoked from the /unsubscribe/:token page.
// The token in the link is signed (shared/emailUnsubscribe.ts). Older links aren't, so anyone
// could make one: those can only turn marketing emails off.
//
// Body:
//   { token, marketing_unsubscribed?: bool, all_unsubscribed?: bool, remove_connections?: bool }
//
// Side effects when remove_connections is true:
//   - Decline every Connection where this email is the recipient (people who
//     shared their shelf with them), so books stop flowing to them.
//   - Clear their Waitlist entries so they stop being notified about
//     "this book is available" the moment someone returns it.
export default async function(req) {
  try {
    const api = createClientFromRequest(req);
    const body = await req.json();
    const { token } = body;

    if (!token) return Response.json({ error: 'Missing token' }, { status: 400 });

    const { email, signed } = decodeEmailToken(token);
    const { marketing_unsubscribed, all_unsubscribed, remove_connections } = signed ? body : { marketing_unsubscribed: true };
    if (!email || !email.includes('@')) {
      return Response.json({ error: 'Invalid unsubscribe token' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const existing = await api.asServiceRole.entities.EmailPreference.filter({ email });
    const prev = existing[0];

    const fields = {
      email,
      marketing_unsubscribed: marketing_unsubscribed === undefined ? (prev?.marketing_unsubscribed ?? true) : marketing_unsubscribed,
      all_unsubscribed: all_unsubscribed === undefined ? (prev?.all_unsubscribed ?? false) : all_unsubscribed,
      unsubscribed_at: now,
    };

    let preferenceId = prev?.id;
    if (preferenceId) {
      await api.asServiceRole.entities.EmailPreference.update(preferenceId, fields);
    } else {
      const created = await api.asServiceRole.entities.EmailPreference.create(fields);
      preferenceId = created.id;
    }

    let connectionsDeclined = 0;
    let waitlistCleared = 0;
    if (remove_connections) {
      // Decline incoming connection requests / shared-shelf relationships where
      // this person is on the receiving end. Preserves the other side's record.
      const incoming = await api.asServiceRole.entities.Connection.filter({
        recipient_email: email,
        status: { $in: ['pending', 'accepted'] },
      }).catch(() => []);
      for (const c of (incoming || [])) {
        try {
          await api.asServiceRole.entities.Connection.update(c.id, { status: 'declined' });
          connectionsDeclined++;
        } catch (e) {
          console.error('Failed to decline connection', c.id, e.message);
        }
      }
      // Remove waitlist entries this email created — they explicitly asked
      // to stop being notified about book availability.
      const waitlist = await api.asServiceRole.entities.Waitlist.filter({ email }).catch(() => []);
      for (const w of (waitlist || [])) {
        try {
          await api.asServiceRole.entities.Waitlist.delete(w.id);
          waitlistCleared++;
        } catch (e) {
          console.error('Failed to clear waitlist', w.id, e.message);
        }
      }
    }

    return Response.json({
      ok: true,
      email,
      preference_id: preferenceId,
      connections_declined: connectionsDeclined,
      waitlist_cleared: waitlistCleared,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}