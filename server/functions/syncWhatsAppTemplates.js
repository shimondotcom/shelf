// Generated from functions/syncWhatsAppTemplates.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { twilioConfigured } from "../agent/channels/twilio.js";
import { syncTemplates } from "../shared/whatsappAlerts.js";
var stdin_default = (async (req) => {
  try {
    const user = await createClientFromRequest(req).auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Admins only" }, { status: 403 });
    if (!twilioConfigured()) return Response.json({ error: "Twilio is not configured" }, { status: 503 });
    const { submit } = await req.json().catch(() => ({}));
    return Response.json({ templates: await syncTemplates({ submit: submit === true }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
});
export {
  stdin_default as default
};
