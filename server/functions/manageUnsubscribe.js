// Generated from functions/manageUnsubscribe.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { decodeEmailToken } from "../shared/emailUnsubscribe.js";
async function stdin_default(req) {
  try {
    const api = createClientFromRequest(req);
    const body = await req.json();
    const { token } = body;
    if (!token) return Response.json({ error: "Missing token" }, { status: 400 });
    const { email, signed } = decodeEmailToken(token);
    const { marketing_unsubscribed, all_unsubscribed, remove_connections } = signed ? body : { marketing_unsubscribed: true };
    if (!email || !email.includes("@")) {
      return Response.json({ error: "Invalid unsubscribe token" }, { status: 400 });
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const existing = await api.asServiceRole.entities.EmailPreference.filter({ email });
    const prev = existing[0];
    const fields = {
      email,
      marketing_unsubscribed: marketing_unsubscribed === void 0 ? prev?.marketing_unsubscribed ?? true : marketing_unsubscribed,
      all_unsubscribed: all_unsubscribed === void 0 ? prev?.all_unsubscribed ?? false : all_unsubscribed,
      unsubscribed_at: now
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
      const incoming = await api.asServiceRole.entities.Connection.filter({
        recipient_email: email,
        status: { $in: ["pending", "accepted"] }
      }).catch(() => []);
      for (const c of incoming || []) {
        try {
          await api.asServiceRole.entities.Connection.update(c.id, { status: "declined" });
          connectionsDeclined++;
        } catch (e) {
          console.error("Failed to decline connection", c.id, e.message);
        }
      }
      const waitlist = await api.asServiceRole.entities.Waitlist.filter({ email }).catch(() => []);
      for (const w of waitlist || []) {
        try {
          await api.asServiceRole.entities.Waitlist.delete(w.id);
          waitlistCleared++;
        } catch (e) {
          console.error("Failed to clear waitlist", w.id, e.message);
        }
      }
    }
    return Response.json({
      ok: true,
      email,
      preference_id: preferenceId,
      connections_declined: connectionsDeclined,
      waitlist_cleared: waitlistCleared
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
export {
  stdin_default as default
};
