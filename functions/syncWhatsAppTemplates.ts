import { createClientFromRequest } from '../server/client.js';
import { twilioConfigured } from "../server/agent/channels/twilio.js";
import { syncTemplates } from "./shared/whatsappAlerts.ts";

// Where each of Dewey's WhatsApp templates stands with Meta, for the admin page.
// { submit: true } first creates the missing ones and sends them for approval. Safe to repeat.
Deno.serve(async (req) => {
  try {
    const user = await createClientFromRequest(req).auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
    if (!twilioConfigured()) return Response.json({ error: 'Twilio is not configured' }, { status: 503 });
    const { submit } = await req.json().catch(() => ({}));
    return Response.json({ templates: await syncTemplates({ submit: submit === true }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
});
