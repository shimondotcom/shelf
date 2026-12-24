// POST /api/agent/twilio — Twilio Messaging webhook (SMS/MMS and WhatsApp).
// Set this URL as the "A message comes in" webhook on the Twilio number, or on the
// WhatsApp sandbox (Messaging > Try it out > Send a WhatsApp message > Sandbox settings).
// Needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN; off (503) without them.
import { waitUntil } from '@vercel/functions';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { resolveSender, isWhatsApp } from '../../server/agent/identity.js';
import { noteInbound, firstNotice, handleAlertReply } from '../../server/agent/alerts.js';
import { say, chooseLang, detectLang } from '../../server/agent/lang.js';
import { validSignature, parseInbound, downloadMedia, sendMessage, twiml } from '../../server/agent/channels/twilio.js';

export const maxDuration = 120;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

async function respond(inbound, user, isNew) {
  try {
    // Who may get alerts. If this fails (say, before its migration has run), still answer.
    const contact = isWhatsApp(inbound.from)
      ? await noteInbound(user, inbound).catch((e) => { console.error('agent contact', e.message); return null; })
      : null;
    if (contact) {
      const answers = await handleAlertReply({ user, contact, text: inbound.text, payload: inbound.payload });
      if (answers) {
        for (const body of answers) await sendMessage({ to: inbound.from, from: inbound.to, body });
        return;
      }
    }
    const images = await Promise.all(inbound.media.slice(0, 4).map(downloadMedia));
    const audio = inbound.audio[0] ? await downloadMedia(inbound.audio[0]) : null;
    const { replies } = await handleMessage({ user, text: inbound.text, images, audio, isNew }, shelfDeps);
    for (const r of replies) {
      const msg = typeof r === 'string' ? { body: r } : { body: r.text, mediaUrl: r.image };
      await sendMessage({ to: inbound.from, from: inbound.to, ...msg });
    }
    const notice = contact && await firstNotice(contact);
    if (notice) await sendMessage({ to: inbound.from, from: inbound.to, body: notice });
  } catch (e) {
    console.error('agent twilio', e);
    const lang = chooseLang(inbound.text, {}, user);
    await sendMessage({ to: inbound.from, from: inbound.to, body: say(lang, 'Sorry, something went wrong on my end. Try that again in a minute.') }).catch(() => {});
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
  // WhatsApp senders get an account on first message; SMS numbers must already be on a profile.
  const { user, isNew } = await resolveSender({ from: inbound.from, profileName: params.ProfileName });
  if (!user) {
    return twiml(say(detectLang(inbound.text), "Hi, I'm Dewey 🤓 from Shelf! I don't know this number yet. Add it to your profile at {url}, then text me a photo of your books.", { url: `${APP_URL}/profile` }));
  }

  waitUntil(respond(inbound, user, isNew));
  if (!inbound.media.length) return twiml('');
  const state = await shelfDeps.loadState(user).catch(() => null);
  return twiml(say(chooseLang(inbound.text, state || {}, user), 'Got it 🤓 reading your books…'));
}
