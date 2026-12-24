// Generated from functions/setAlertChannel.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { CHANNELS } from "../shared/whatsappAlerts.js";
import { isPhoneOnly } from "../shared/whatsapp.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { channel } = await req.json();
    if (!CHANNELS.includes(channel)) return Response.json({ error: "Something went wrong. Please try again." }, { status: 400 });
    const db = api.asServiceRole.entities;
    const [link] = isPhoneOnly(user.email) ? [] : await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (!link) return Response.json({ error: "WhatsApp is not available for this account." }, { status: 400 });
    if (channel !== "email") {
      const [contact] = await db.WhatsappContact.filter({ address: `whatsapp:${link.phone}` }, null, 1);
      if (contact?.stopped_at) await db.WhatsappContact.update(contact.id, { stopped_at: null });
    }
    await db.User.update(user.id, { alert_channel: channel });
    return Response.json({ channel });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
