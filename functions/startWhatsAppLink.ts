import { createClientFromRequest } from '../server/client.js';
import { deweyEnabled, isPhoneOnly, LINK_TTL_MS, newLinkCode } from "./shared/whatsapp.ts";

// A one-time code for the signed-in person to send to Dewey -> { code, expires_at }
// server/agent/link.js reads it back and connects the number it came from.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!deweyEnabled() || isPhoneOnly(user.email)) return Response.json({ error: 'WhatsApp is not available for this account.' }, { status: 400 });

    const codes = api.asServiceRole.entities.WhatsappLinkCode;
    const existing = await codes.filter({ user_id: user.id }, '-created_date', 20);
    // Reopening the page keeps the same code while it has time left.
    const fresh = existing.find((c) => c.code.startsWith('SHELF-') && !c.phone && new Date(c.expires_at).getTime() - Date.now() > LINK_TTL_MS / 3);
    for (const c of existing) if (c !== fresh) await codes.delete(c.id);
    const row = fresh || await codes.create({ code: newLinkCode(), user_id: user.id, expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString() });
    return Response.json({ code: row.code, expires_at: row.expires_at });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
