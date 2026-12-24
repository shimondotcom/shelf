// Generated from functions/startWhatsAppLink.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { deweyEnabled, isPhoneOnly, LINK_TTL_MS, newLinkCode } from "../shared/whatsapp.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!deweyEnabled() || isPhoneOnly(user.email)) return Response.json({ error: "WhatsApp is not available for this account." }, { status: 400 });
    const codes = api.asServiceRole.entities.WhatsappLinkCode;
    const existing = await codes.filter({ user_id: user.id }, "-created_date", 20);
    const fresh = existing.find((c) => c.code.startsWith("SHELF-") && !c.phone && new Date(c.expires_at).getTime() - Date.now() > LINK_TTL_MS / 3);
    for (const c of existing) if (c !== fresh) await codes.delete(c.id);
    const row = fresh || await codes.create({ code: newLinkCode(), user_id: user.id, expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString() });
    return Response.json({ code: row.code, expires_at: row.expires_at });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
