import { createClientFromRequest } from '../server/client.js';
import { isPhoneOnly } from "./shared/whatsapp.ts";

// Disconnects the signed-in person's WhatsApp number from their account.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    // The number is the only way into a WhatsApp-only account.
    if (isPhoneOnly(user.email)) return Response.json({ error: 'WhatsApp is not available for this account.' }, { status: 400 });

    const db = api.asServiceRole.entities;
    const [link] = await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) {
      await db.WhatsappLink.delete(link.id);
      if (user.phone_number === link.phone) await db.User.update(user.id, { phone_number: null, phone_type: 'regular' });
    }
    return Response.json({ status: 'none' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
