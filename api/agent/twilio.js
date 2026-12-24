// POST /api/agent/twilio — Twilio Messaging webhook (SMS/MMS and WhatsApp).
// Set this URL as the "A message comes in" webhook on the Twilio number, or on the
// WhatsApp sandbox (Messaging > Try it out > Send a WhatsApp message > Sandbox settings).
// Needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN; off (503) without them.
import { waitUntil } from '@vercel/functions';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { isWhatsApp, resolveSender } from '../../server/agent/identity.js';
import { askAboutClaim, handleLinking } from '../../server/agent/link.js';
import { say, chooseLang, detectLang } from '../../server/agent/lang.js';
import { validSignature, parseInbound, downloadMedia, sendMessage, twiml } from '../../server/agent/channels/twilio.js';

export const maxDuration = 120;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

async function respond(inbound, user, isNew) {
  try {
    const images = await Promise.all(inbound.media.slice(0, 4).map(downloadMedia));
    const audio = inbound.audio[0] ? await downloadMedia(inbound.audio[0]) : null;
    const { replies } = await handleMessage({ user, text: inbound.text, images, audio, isNew }, shelfDeps);
    for (const r of replies) {
      const msg = typeof r === 'string' ? { body: r } : { body: r.text, mediaUrl: r.image };
      await sendMessage({ to: inbound.from, from: inbound.to, ...msg });
    }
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
  // Connecting this number to a web account comes before the conversation.
  const linking = isWhatsApp(inbound.from) ? await handleLinking(inbound) : {};
  if (linking.reply) return twiml(linking.reply);

  // WhatsApp senders get an account on first message; SMS numbers must already be known.
  const { user, isNew, claim, disabled } = await resolveSender({ from: inbound.from, profileName: params.ProfileName, ownShelf: linking.ownShelf });
  if (disabled) return twiml('');
  if (claim) return twiml(await askAboutClaim(inbound, claim));
  if (!user) {
    return twiml(say(detectLang(inbound.text), "Hi, I'm Dewey 🤓 from Shelf! I don't know this number yet. Message me on WhatsApp to get started, or visit {url}.", { url: APP_URL }));
  }

  waitUntil(respond(inbound, user, isNew));
  if (!inbound.media.length) return twiml('');
  const state = await shelfDeps.loadState(user).catch(() => null);
  return twiml(say(chooseLang(inbound.text, state || {}, user), 'Got it 🤓 reading your books…'));
}
