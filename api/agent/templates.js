// Dewey's WhatsApp message templates (functions/shared/whatsappTemplates.ts). Admins only.
// GET:  where each template stands with Meta (missing, pending, approved, rejected).
// POST: create the missing ones in Twilio and submit them to Meta. Safe to repeat.
import { createClientFromRequest } from '../../server/client.js';
import { twilioConfigured } from '../../server/agent/channels/twilio.js';
import { syncTemplates } from '../../server/shared/whatsappAlerts.js';

export const maxDuration = 120;

async function run(request, submit) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
  if (!twilioConfigured()) return Response.json({ error: 'Twilio is not configured' }, { status: 503 });
  try {
    return Response.json({ templates: await syncTemplates({ submit }) });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}

export const GET = (request) => run(request, false);
export const POST = (request) => run(request, true);
