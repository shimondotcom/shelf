// Twilio transport for the agent: one webhook serves both SMS/MMS and WhatsApp
// ("whatsapp:+1..." addresses). Inbound messages are acknowledged at once and the
// real reply is sent through the REST API, because reading a photo can take longer
// than Twilio's 15 second webhook timeout.
import { createHmac, timingSafeEqual } from 'node:crypto';

const SID = () => process.env.TWILIO_ACCOUNT_SID;
const TOKEN = () => process.env.TWILIO_AUTH_TOKEN;
export const twilioConfigured = () => !!(SID() && TOKEN());
const basic = () => 'Basic ' + Buffer.from(`${SID()}:${TOKEN()}`).toString('base64');

// https://www.twilio.com/docs/usage/security#validating-requests
export function validSignature(url, params, signature, authToken = TOKEN()) {
  if (!authToken || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const expected = createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Webhook form fields -> channel-neutral inbound message.
export function parseInbound(params) {
  const count = Number(params.NumMedia || 0);
  const media = [];
  const audio = [];
  for (let i = 0; i < count; i++) {
    const type = params[`MediaContentType${i}`] || '';
    if (type.startsWith('image/')) media.push({ url: params[`MediaUrl${i}`], mediaType: type });
    if (type.startsWith('audio/')) audio.push({ url: params[`MediaUrl${i}`], mediaType: type });
  }
  // payload: the id of the button they tapped on one of our templates, if any
  return { sid: params.MessageSid || '', from: params.From, to: params.To, text: params.Body || '', media, audio, payload: params.ButtonPayload || '' };
}

// Twilio media URLs need the account credentials, so download them ourselves
// rather than handing the URL to the model.
export async function downloadMedia({ url, mediaType }) {
  const res = await fetch(url, { headers: { Authorization: basic() }, redirect: 'follow' });
  if (!res.ok) throw new Error(`media download failed: ${res.status}`);
  return { data: new Uint8Array(await res.arrayBuffer()), mediaType: res.headers.get('content-type') || mediaType };
}

// Where Twilio reports each sent message's fate (delivered, failed + error code).
export const statusUrl = () => process.env.TWILIO_STATUS_URL
  || (process.env.TWILIO_WEBHOOK_URL ? process.env.TWILIO_WEBHOOK_URL.replace(/\/twilio$/, '/twilio-status') : '');

// Either a body, or a template: contentSid with its contentVariables.
export async function sendMessage({ to, from, body, mediaUrl, contentSid, contentVariables }) {
  const form = new URLSearchParams({ To: to, From: from });
  if (contentSid) {
    form.set('ContentSid', contentSid);
    form.set('ContentVariables', JSON.stringify(contentVariables || {}));
  } else form.set('Body', (body || '').slice(0, 1600));
  if (mediaUrl) form.set('MediaUrl', mediaUrl);
  if (statusUrl()) form.set('StatusCallback', statusUrl());
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID()}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: basic(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  if (!res.ok) throw new Error(`twilio send failed: ${res.status} ${await res.text()}`);
  const msg = await res.json();
  console.log('agent twilio sent', JSON.stringify({ sid: msg.sid, status: msg.status, error_code: msg.error_code }));
  return msg;
}

// Shows "typing…" in WhatsApp for up to 25 seconds, or until the answer arrives.
// https://www.twilio.com/docs/whatsapp/api/typing-indicators-resource (beta, so it may fail)
export async function sendTyping(messageId) {
  const res = await fetch('https://messaging.twilio.com/v3/Indicators/Typing.json', {
    method: 'POST',
    headers: { Authorization: basic(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel: 'WHATSAPP', messageId }),
  });
  if (!res.ok) throw new Error(`twilio typing failed: ${res.status} ${await res.text()}`);
}

// Twilio's Content API, where message templates live.
export async function twilioContent(method, path, body) {
  const res = await fetch(`https://content.twilio.com/v1${path}`, {
    method,
    headers: { Authorization: basic(), ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`twilio content failed: ${res.status} ${await res.text()}`);
  return res.json();
}

// One sent message, as Twilio has it now (status, error_code, error_message).
export async function fetchMessage(sid) {
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID()}/Messages/${encodeURIComponent(sid)}.json`, {
    headers: { Authorization: basic() },
  });
  if (!res.ok) throw new Error(`twilio fetch failed: ${res.status}`);
  const m = await res.json();
  return { sid: m.sid, status: m.status, error_code: m.error_code, error_message: m.error_message, from: m.from, date_created: m.date_created };
}

// The newest photos this number sent on WhatsApp, as media URLs for downloadMedia.
export async function photosFrom(phone, most) {
  const get = async (path) => {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID()}/${path}`, { headers: { Authorization: basic() } });
    if (!res.ok) throw new Error(`twilio fetch failed: ${res.status}`);
    return res.json();
  };
  const { messages } = await get(`Messages.json?${new URLSearchParams({ From: `whatsapp:${phone}`, PageSize: 100 })}`);
  const urls = [];
  for (const m of messages.filter((x) => Number(x.num_media) > 0)) {
    const { media_list } = await get(`Messages/${m.sid}/Media.json`);
    urls.push(...media_list.filter((f) => f.content_type.startsWith('image/')).map((f) => `https://api.twilio.com${f.uri.replace(/\.json$/, '')}`));
    if (urls.length >= most) break;
  }
  return urls.slice(0, most);
}

const escapeXml = (s) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

export function twiml(message) {
  const body = message ? `<Message>${escapeXml(message)}</Message>` : '';
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    headers: { 'Content-Type': 'text/xml' },
  });
}
