// POST /api/agent/twilio — Twilio Messaging webhook (SMS/MMS and WhatsApp).
// Set this URL as the "A message comes in" webhook on the Twilio number, or on the
// WhatsApp sandbox (Messaging > Try it out > Send a WhatsApp message > Sandbox settings).
// Needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN; off (503) without them.
import { waitUntil } from '@vercel/functions';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { e164, isWhatsApp, linkedUser, resolveSender } from '../../server/agent/identity.js';
import { askAboutClaim, handleLinking, linkStore } from '../../server/agent/link.js';
import { answerSignIn, readSignIn } from '../../server/agent/signin.js';
import { noteInbound, firstNotice, withNotice, handleAlertReply } from '../../server/agent/alerts.js';
import { boldReplies } from '../../server/agent/bold.js';
import { say, chooseLang, detectLang } from '../../server/agent/lang.js';
import { sendTemplate } from '../../server/shared/whatsappAlerts.js';
import { movedReply } from '../../server/agent/moved.js';
import { takeTurn } from '../../server/agent/turns.js';
import { validSignature, parseInbound, downloadMedia, quotedMessage, sendMessage, sendTyping, twiml, whenSent } from '../../server/agent/channels/twilio.js';

// A photo of a whole shelf takes the longest, and several can come at once (turns.js).
export const maxDuration = 300;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// Most photos are read while WhatsApp shows "typing…". Say something only when it takes longer.
const SLOW = 18_000;

async function respond(inbound, user, isNew) {
  const typing = () => { if (isWhatsApp(inbound.from) && inbound.sid) sendTyping(inbound.sid).catch((e) => console.error('agent typing', e.message)); };
  typing();
  let slow = null;
  let waiting = null;
  let turn = null;
  try {
    // Who may get alerts. If this fails (say, before its migration has run), still answer.
    const contact = isWhatsApp(inbound.from)
      ? await noteInbound(user, inbound).catch((e) => { console.error('agent contact', e.message); return null; })
      : null;
    // Messages sent in a row are answered in order, or as one (turns.js).
    turn = await takeTurn(user, inbound);
    if (contact) {
      const answers = await handleAlertReply({ user, contact, text: inbound.text, payload: inbound.payload });
      if (answers) {
        for (const body of answers) await sendMessage({ to: inbound.from, from: inbound.to, body });
        await shelfDeps.record({ ...user, lang: contact.lang }, { kind: 'alert_reply', text: inbound.text, replies: answers });
        return;
      }
    }
    if (inbound.media.length) {
      slow = setTimeout(() => {
        waiting = shelfDeps.loadState(user).catch(() => null)
          .then((state) => sendMessage({ to: inbound.from, from: inbound.to, body: say(chooseLang(inbound.text, state || {}, user), 'Got it 🤓 reading your books…') }))
          .then(typing, (e) => console.error('agent slow', e.message));
      }, SLOW);
    }
    const [quote, ...images] = await Promise.all([
      quotedMessage(inbound).catch((e) => { console.error('agent quote', e.message); return null; }),
      ...inbound.media.slice(0, 4).map(downloadMedia),
    ]);
    if (inbound.replyTo) console.log('agent quote', JSON.stringify({ found: !!quote, mine: !!quote?.mine })); // never its words
    const audio = inbound.audio[0] ? await downloadMedia(inbound.audio[0]) : null;
    // The number tells which country they're in, so what day and time it is for them.
    const located = String(user.phone_number || '').startsWith('+') ? user : { ...user, phone_number: e164(inbound.from) };
    const { replies, underage, waitlisted, joined } = await handleMessage({ user: located, text: turn.text, next: turn.next, images, audio, isNew, payload: inbound.payload, quote, location: inbound.location, video: inbound.video }, shelfDeps);
    clearTimeout(slow);
    await waiting; // keeps "reading…" ahead of the answer
    if (joined) return; // the message after this one answers both
    const notice = contact && !underage && !waitlisted && await firstNotice(contact, user).catch((e) => { console.error('agent notice', e.message); return null; });
    let before = null;
    for (const r of withNotice(boldReplies(replies), notice)) {
      if (before) await whenSent(before);
      before = null;
      // With buttons: a template, or just its words when that fails.
      if (r.template && contact) {
        const sent = await sendTemplate({ ...contact, lang: r.template.lang }, r.template.kind, r.template.values).catch((e) => { console.error('agent buttons', r.template.kind, e.message); return null; });
        if (sent) continue;
      }
      const msg = typeof r === 'string' ? { body: r } : { body: r.text, mediaUrl: r.image };
      before = (await sendMessage({ to: inbound.from, from: inbound.to, ...msg })).sid;
    }
  } catch (e) {
    clearTimeout(slow);
    console.error('agent twilio', e);
    await shelfDeps.record(user, { kind: 'error', text: inbound.text, photos: inbound.media.length, voice: !!inbound.audio.length });
    const lang = chooseLang(inbound.text, {}, user);
    await sendMessage({ to: inbound.from, from: inbound.to, body: say(lang, 'Sorry, something went wrong on my end. Try that again in a minute.') }).catch(() => {});
  } finally {
    await turn?.done();
  }
}

// Someone who connects or signs in may never write again, so remember them for alerts here too, and
// say so, unless Dewey is waiting for a yes or no.
async function noticeAfterLinking(inbound) {
  try {
    const user = await linkedUser(inbound.from);
    if (!user || user.disabled) return null;
    // The code is in Latin letters, so it says nothing about their language.
    const contact = await noteInbound(user, { ...inbound, text: inbound.text.replace(/(?:SHELF|LOGIN)-\w+/gi, '') });
    return (await linkStore.heldCode(e164(inbound.from))) ? null : await firstNotice(contact, user);
  } catch (e) {
    console.error('agent contact', e.message);
    return null;
  }
}

export async function POST(request) {
  if (!process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_ACCOUNT_SID) {
    return Response.json({ error: 'Twilio is not configured' }, { status: 503 });
  }
  const params = Object.fromEntries(new URLSearchParams(await request.text()));
  const url = process.env.TWILIO_WEBHOOK_URL || request.url;
  const moved = movedReply(parseInbound(params));
  if (moved) return twiml(moved);
  if (!validSignature(url, params, request.headers.get('x-twilio-signature'))) {
    return Response.json({ error: 'Bad signature' }, { status: 403 });
  }

  const inbound = parseInbound(params);
  // Connecting this number to a web account comes before the conversation.
  const linking = isWhatsApp(inbound.from) ? await handleLinking(inbound) : {};
  if (linking.reply) return twiml([linking.reply, await noticeAfterLinking(inbound)].filter(Boolean).join('\n\n'));

  // WhatsApp senders get an account on first message; SMS numbers must already be known.
  const { user, isNew, claim, disabled } = await resolveSender({ from: inbound.from, profileName: params.ProfileName, ownShelf: linking.ownShelf });
  if (disabled) return twiml('');
  if (claim) return twiml(await askAboutClaim(inbound, claim));
  if (!user) {
    return twiml(say(detectLang(inbound.text), "Hi, I'm Dewey 🤓 from Shelf! I don't know this number yet. Message me on WhatsApp to get started, or visit {url}.", { url: APP_URL }));
  }

  // "Sign in to Shelf", from the website's sign-in page.
  const signIn = isWhatsApp(inbound.from) ? readSignIn(inbound.text) : null;
  if (signIn) return twiml([await answerSignIn({ user, isNew, signIn }), await noticeAfterLinking(inbound)].filter(Boolean).join('\n\n'));

  waitUntil(respond(inbound, user, isNew));
  return twiml('');
}
