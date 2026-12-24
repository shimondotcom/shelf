// Generated from functions/disconnectWhatsApp.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { isPhoneOnly } from "../shared/whatsapp.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (isPhoneOnly(user.email)) return Response.json({ error: "WhatsApp is not available for this account." }, { status: 400 });
    const db = api.asServiceRole.entities;
    const [link] = await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) {
      await db.WhatsappLink.delete(link.id);
      if (user.phone_number === link.phone) await db.User.update(user.id, { phone_number: null, phone_type: "regular" });
    }
    return Response.json({ status: "none" });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
