import { createClientFromRequest } from '../server/client.js';
import { alertChannel } from "./shared/whatsappAlerts.ts";
import { deweyEnabled, isPhoneOnly } from "./shared/whatsapp.ts";

// Whether the signed-in person's WhatsApp is connected.
// -> { available, status: 'linked' | 'confirm' | 'waiting' | 'none', phone, channel }
//    confirm: their code arrived and Dewey asked them a question in WhatsApp
//    channel: where they get alerts, 'both' | 'whatsapp' | 'email' (also after texting STOP)
//    available: false when there's nothing to offer (no Dewey here, or a WhatsApp-only account)
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!deweyEnabled() || isPhoneOnly(user.email)) return Response.json({ available: false, status: 'none', phone: null });

    const db = api.asServiceRole.entities;
    const [link] = await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) {
      const [contact] = await db.WhatsappContact.filter({ address: `whatsapp:${link.phone}` }, null, 1);
      return Response.json({ available: true, status: 'linked', phone: link.phone, channel: contact?.stopped_at ? 'email' : alertChannel(user) });
    }

    const codes = (await db.WhatsappLinkCode.filter({ user_id: user.id }, '-created_date', 20))
      .filter((c) => c.code.startsWith('SHELF-') && new Date(c.expires_at).getTime() > Date.now());
    const status = codes.some((c) => c.phone) ? 'confirm' : codes.length ? 'waiting' : 'none';
    return Response.json({ available: true, status, phone: null });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
