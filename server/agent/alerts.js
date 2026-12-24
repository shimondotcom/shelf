// The receiving side of Dewey's WhatsApp alerts (sent from functions/shared/whatsappAlerts.ts):
// remembers who wrote and when, STOP / START, and the buttons on a borrow request.
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction } from '../client.js';
import { sendTemplate } from '../shared/whatsappAlerts.js';
import { say, detectLang } from './lang.js';
import { userLang } from '../shared/emailLanguage.js';

const STOP = /^(stop|stop all|stop alerts|unsubscribe|עצור|עצרו|הסר|הסירו|די)[.!]*$/i;
const START = /^(start|start alerts|unstop|התחל|התחילו)[.!]*$/i;

export const alertCommand = (text) => {
  const t = String(text || '').trim();
  return STOP.test(t) ? 'stop' : START.test(t) ? 'start' : null;
};

// "lend:approve:<request id>" -> { action, requestId }
export function lendButton(payload) {
  const m = String(payload || '').match(/^lend:(approve|reject|handover):([\w-]+)$/);
  return m ? { action: m[1], requestId: m[2] } : null;
}

const db = createEntities(admin);

// Records that this number wrote, and in which language. Alerts use the language set
// on the website, or this one for people who joined over WhatsApp and have none.
export async function noteInbound(user, inbound, { entities = db } = {}) {
  const lang = detectLang(inbound.text);
  const now = new Date().toISOString();
  const patch = { sender: inbound.to, user_email: user.email.toLowerCase(), last_inbound_at: now, ...(lang && { lang }) };
  const [known] = await entities.WhatsappContact.filter({ address: inbound.from }, null, 1);
  const contact = known
    ? await entities.WhatsappContact.update(known.id, patch)
    : await entities.WhatsappContact.create({ address: inbound.from, ...patch });
  return { ...contact, lang: contact.lang || userLang(user) };
}

// Once per number: say that Dewey will write first, and how to stop it. Several photos
// arrive as several messages at once, so the first to add the row is the one that says it.
export async function firstNotice(contact, { entities = db } = {}) {
  if (contact.stopped_at) return null;
  const id = `notice:${contact.address}`;
  if ((await entities.WhatsappAlert.filter({ id }, null, 1)).length) return null;
  try {
    await entities.WhatsappAlert.create({ id, user_email: contact.user_email, kind: 'notice' });
  } catch (e) {
    if (!/duplicate key/i.test(e.message)) console.error('agent notice', e.message);
    return null;
  }
  return say(contact.lang, 'I\'ll also message you here when someone asks for one of your books, answers your request, or a book is due back. Text STOP any time to turn that off.');
}

// Handles STOP, START and taps on alert buttons. Returns the texts to send back, or
// null when the message is for the usual conversation.
export async function handleAlertReply({ user, contact, text, payload }, { entities = db, invoke = invokeFunction, send = sendTemplate } = {}) {
  const command = alertCommand(text);
  if (command) {
    await entities.WhatsappContact.update(contact.id, { stopped_at: command === 'stop' ? new Date().toISOString() : null });
    return [command === 'stop'
      ? say(contact.lang, 'OK, I won\'t message you first anymore. You can still text me any time. Text START to turn alerts back on.')
      : say(contact.lang, 'Alerts are back on. I\'ll message you about borrow requests and due dates. Text STOP to turn them off.')];
  }

  const button = lendButton(payload);
  if (!button) return null;
  const { action, requestId } = button;
  const request = await entities.LendingRequest.get(requestId).catch(() => null);
  if (!request) return [say(contact.lang, 'I can\'t find that request anymore.')];
  try {
    // respondLendingRequest checks that this person owns the book.
    await invoke('respondLendingRequest', { request_id: requestId, action }, { actorEmail: user.email });
  } catch (e) {
    console.error('agent lend button', action, e.message);
    return [e.status === 409 ? say(contact.lang, 'That request was already answered, or the book is lent out.')
      : e.status === 403 || e.status === 404 ? say(contact.lang, 'I can\'t find that request anymore.')
        : say(contact.lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
  const name = request.requester_name || 'them';
  const title = request.book_title || 'the book';
  if (action === 'reject') return [say(contact.lang, 'OK, I let {name} know you can\'t lend "{title}" right now.', { name, title })];
  if (action === 'handover') return [say(contact.lang, '✓ "{title}" is marked as lent to {name}.', { name, title })];
  // The approval already went through, so never let the follow-up look like a failure.
  const asked = await send(contact, 'handover', [name, title, requestId]).then(() => true, (e) => { console.error('agent handover', e.message); return false; });
  return [
    !asked && say(contact.lang, '✓ I told {name} it\'s a yes. Once you\'ve handed the book over, mark it as lent on your Shelf dashboard.', { name }),
    request.requester_phone && say(contact.lang, 'You can reach {name} at {phone}.', { name, phone: request.requester_phone }),
  ].filter(Boolean);
}
