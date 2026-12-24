import { createClientFromRequest } from '../server/client.js';
import { deweyEnabled, isPhoneOnly } from "./shared/whatsapp.ts";

// Whether the signed-in person's WhatsApp is connected.
// -> { available, status: 'linked' | 'confirm' | 'waiting' | 'none', phone }
//    confirm: their code arrived and Dewey asked them a question in WhatsApp
//    available: false when there's nothing to offer (no Dewey here, or a WhatsApp-only account)
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!deweyEnabled() || isPhoneOnly(user.email)) return Response.json({ available: false, status: 'none', phone: null });

    const db = api.asServiceRole.entities;
    const [link] = await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) return Response.json({ available: true, status: 'linked', phone: link.phone });

    const codes = (await db.WhatsappLinkCode.filter({ user_id: user.id }, '-created_date', 20))
      .filter((c) => c.code.startsWith('SHELF-') && new Date(c.expires_at).getTime() > Date.now());
    const status = codes.some((c) => c.phone) ? 'confirm' : codes.length ? 'waiting' : 'none';
    return Response.json({ available: true, status, phone: null });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
