// Twilio's delivery reports for Dewey's messages.
// POST: the StatusCallback Twilio calls as a sent message moves on (queued, sent,
//       delivered, read, failed). Failures are logged with Twilio's error code.
// GET ?sid=SM...: admins look up one message's status and error from Twilio.
import { createClientFromRequest } from '../../server/client.js';
import { validSignature, statusUrl, fetchMessage } from '../../server/agent/channels/twilio.js';

const configured = () => process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_ACCOUNT_SID;

export async function POST(request) {
  if (!configured()) return new Response('', { status: 503 });
  const params = Object.fromEntries(new URLSearchParams(await request.text()));
  if (!validSignature(statusUrl() || request.url, params, request.headers.get('x-twilio-signature'))) {
    return new Response('', { status: 403 });
  }
  const report = { sid: params.MessageSid, status: params.MessageStatus, error_code: params.ErrorCode || null, to: params.To ? `…${String(params.To).slice(-4)}` : '' };
  if (report.error_code || report.status === 'failed' || report.status === 'undelivered') console.error('agent twilio status', JSON.stringify(report));
  else console.log('agent twilio status', JSON.stringify(report));
  return new Response(null, { status: 204 });
}

export async function GET(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
  if (!configured()) return Response.json({ error: 'Twilio is not configured' }, { status: 503 });
  const sid = new URL(request.url).searchParams.get('sid') || '';
  if (!/^(SM|MM)[0-9a-f]{32}$/i.test(sid)) return Response.json({ error: 'Pass ?sid=SM…' }, { status: 400 });
  try {
    return Response.json(await fetchMessage(sid));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}
