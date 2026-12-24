// Generated from functions/getWhatsAppLink.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { alertChannel } from "../shared/whatsappAlerts.js";
import { deweyEnabled, isPhoneOnly } from "../shared/whatsapp.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!deweyEnabled() || isPhoneOnly(user.email)) return Response.json({ available: false, status: "none", phone: null });
    const db = api.asServiceRole.entities;
    const [link] = await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) {
      const [contact] = await db.WhatsappContact.filter({ address: `whatsapp:${link.phone}` }, null, 1);
      return Response.json({ available: true, status: "linked", phone: link.phone, channel: contact?.stopped_at ? "email" : alertChannel(user) });
    }
    const codes = (await db.WhatsappLinkCode.filter({ user_id: user.id }, "-created_date", 20)).filter((c) => c.code.startsWith("SHELF-") && new Date(c.expires_at).getTime() > Date.now());
    const status = codes.some((c) => c.phone) ? "confirm" : codes.length ? "waiting" : "none";
    return Response.json({ available: true, status, phone: null });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
