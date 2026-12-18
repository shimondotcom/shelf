// POST /api/agent/twilio — Twilio Messaging webhook (SMS/MMS and WhatsApp).
// Set this URL as the "A message comes in" webhook on the Twilio number.
// Needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN; off (503) without them.
import { waitUntil } from '@vercel/functions';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps, findUserByPhone } from '../../server/agent/deps.js';
import { validSignature, parseInbound, downloadMedia, sendMessage, twiml } from '../../server/agent/channels/twilio.js';

export const maxDuration = 120;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

async function respond(inbound, user) {
  try {
    const images = await Promise.all(inbound.media.slice(0, 4).map(downloadMedia));
    const { replies } = await handleMessage({ user, text: inbound.text, images }, shelfDeps);
    for (const body of replies) await sendMessage({ to: inbound.from, from: inbound.to, body });
  } catch (e) {
    console.error('agent twilio', e);
    await sendMessage({ to: inbound.from, from: inbound.to, body: 'Sorry, something went wrong on my end. Try that again in a minute.' }).catch(() => {});
  }
}

export async function POST(request) {
  if (!process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_ACCOUNT_SID) {
    return Response.json({ error: 'Twilio is not configured' }, { status: 503 });
  }
  const params = Object.fromEntries(new URLSearchParams(await request.text()));
  const url = process.env.TWILIO_WEBHOOK_URL || request.url;
  if (!validSignature(url, params, request.headers.get('x-twilio-signature'))) {
    return Response.json({ error: 'Bad signature' }, { status: 403 });
  }

  const inbound = parseInbound(params);
  const user = await findUserByPhone(inbound.from);
  if (!user) {
    return twiml(`Hi, I'm Shelf! I don't know this number yet. Add it to your profile at ${APP_URL}/profile, then text me a photo of your books.`);
  }

  waitUntil(respond(inbound, user));
  return twiml(inbound.media.length ? 'Got it, reading your books…' : '');
}
