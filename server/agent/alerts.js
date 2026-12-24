// The receiving side of Dewey's WhatsApp alerts (sent from functions/shared/whatsappAlerts.ts):
// remembers who wrote and when, STOP / START, and the buttons on a borrow request.
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction } from '../client.js';
import { sendTemplate } from '../shared/whatsappAlerts.js';
import { say, currentLang, detectLang } from './lang.js';
import { toEnglish } from './words.js';
import { userLang } from '../shared/emailLanguage.js';
import { CURRENCIES, currencyFor, money } from '../shared/deposits.js';
import { signInLink } from './identity.js';

const STOP = /^(stop|stop all|stop alerts|unsubscribe|עצור|עצרו|הסר|הסירו|די)[.!]*$/i;
const START = /^(start|start alerts|unstop|התחל|התחילו)[.!]*$/i;

export const alertCommand = (text) => {
  const t = String(toEnglish(text)?.text || text || '').trim();
  return STOP.test(t) ? 'stop' : START.test(t) ? 'start' : null;
};

// "lend:approve:<request id>" -> { action, requestId }
export function lendButton(payload) {
  const m = String(payload || '').match(/^lend:(approve|reject|handover|deposit):([\w-]+)$/);
  return m ? { action: m[1], requestId: m[2] } : null;
}

// "deposit:card:<deposit id>" -> { step, depositId }
export function depositButton(payload) {
  const m = String(payload || '').match(/^deposit:(card|back|returned):([\w-]+)$/);
  return m ? { step: m[1], depositId: m[2] } : null;
}

const db = createEntities(admin);
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// Buttons on the deposit messages. The functions they call check who is asking.
async function handleDepositButton({ user, contact }, { step, depositId }, { entities, invoke, link }) {
  const d = await entities.Deposit.get(depositId).catch(() => null);
  const me = user.email.toLowerCase();
  if (!d || me !== (step === 'back' ? d.lender_email : d.borrower_email)) return [say(contact.lang, 'I can\'t find that request anymore.')];
  try {
    if (step === 'card') {
      if (d.status !== 'requested') return [say(contact.lang, 'That\'s already been taken care of.')];
      return [say(contact.lang, 'Save your card here (the link signs you in, so don\'t share it): {link}', { link: await link(user, `/deposit/${d.id}`) })];
    }
    if (step === 'back') {
      if (!['active', 'claimed', 'disputed', 'charge_failed'].includes(d.status)) return [say(contact.lang, 'That\'s already been taken care of.')];
      await invoke('returnBook', { book_id: d.book_id }, { actorEmail: user.email });
      return [say(contact.lang, '✓ "{title}" is back on your shelf and the deposit is released.', { title: d.book_title })];
    }
    await invoke('depositAction', { deposit_id: d.id, action: 'returned' }, { actorEmail: user.email });
    return [say(contact.lang, 'OK, I\'ve passed that on. Your card won\'t be charged unless a person has looked into it.')];
  } catch (e) {
    console.error('agent deposit button', step, e.message);
    return [e.status === 409 ? say(contact.lang, 'That\'s already been taken care of.') : say(contact.lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
}

// Records that this number wrote, and in which language. Alerts use the language set
// on the website, or this one for people who joined over WhatsApp and have none.
export async function noteInbound(user, inbound, { entities = db } = {}) {
  const lang = toEnglish(inbound.text, currentLang({}, user))?.lang || detectLang(inbound.text, currentLang({}, user));
  const now = new Date().toISOString();
  const patch = { sender: inbound.to, user_email: user.email.toLowerCase(), last_inbound_at: now, ...(lang && { lang }) };
  const [known] = await entities.WhatsappContact.filter({ address: inbound.from }, null, 1);
  const contact = known
    ? await entities.WhatsappContact.update(known.id, patch)
    : await entities.WhatsappContact.create({ address: inbound.from, ...patch });
  return { ...contact, lang: contact.lang || userLang(user) };
}

// Things to say once per number: that Dewey keeps the conversation, and that he will
// write first and how to stop it. Several photos arrive as several messages at once, so
// the first to add the row is the one that says it.
async function sayOnce(id, contact, entities) {
  if ((await entities.WhatsappAlert.filter({ id }, null, 1)).length) return false;
  try {
    await entities.WhatsappAlert.create({ id, user_email: contact.user_email, kind: 'notice' });
    return true;
  } catch (e) {
    if (!/duplicate key/i.test(e.message)) console.error('agent notice', e.message);
    return false;
  }
}

export async function firstNotice(contact, { entities = db } = {}) {
  const alerts = !contact.stopped_at && await sayOnce(`notice:${contact.address}`, contact, entities);
  const keeps = await sayOnce(`keeps:${contact.address}`, contact, entities);
  return [
    alerts && say(contact.lang, 'I\'ll also message you here when someone asks for one of your books, answers your request, or a book is due back. Text STOP any time to turn that off.'),
    keeps && say(contact.lang, 'I keep our chats for 90 days, so the Shelf team can make me better. More about that: {url}', { url: `${APP_URL}/privacy` }),
  ].filter(Boolean).join('\n\n') || null;
}

// Handles STOP, START and taps on alert buttons. Returns the texts to send back, or
// null when the message is for the usual conversation.
export async function handleAlertReply({ user, contact, text, payload }, { entities = db, invoke = invokeFunction, send = sendTemplate, link = signInLink } = {}) {
  const command = alertCommand(text);
  if (command) {
    await entities.WhatsappContact.update(contact.id, { stopped_at: command === 'stop' ? new Date().toISOString() : null });
    return [command === 'stop'
      ? say(contact.lang, 'OK, I won\'t message you first anymore. You can still text me any time. Text START to turn alerts back on.')
      : say(contact.lang, 'Alerts are back on. I\'ll message you about borrow requests and due dates. Text STOP to turn them off.')];
  }

  const onDeposit = depositButton(payload);
  if (onDeposit) return handleDepositButton({ user, contact }, onDeposit, { entities, invoke, link });

  const button = lendButton(payload);
  if (!button) return null;
  const { action, requestId } = button;
  const request = await entities.LendingRequest.get(requestId).catch(() => null);
  if (!request) return [say(contact.lang, 'I can\'t find that request anymore.')];
  try {
    // respondLendingRequest checks that this person owns the book.
    // "Ask for a deposit" is an approval with the usual amount.
    const deposit = action === 'deposit' ? CURRENCIES[currencyFor(user)].suggested : 0;
    await invoke('respondLendingRequest', deposit
      ? { request_id: requestId, action: 'approve', deposit_amount: deposit / 100 }
      : { request_id: requestId, action }, { actorEmail: user.email });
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
  if (action === 'deposit') {
    const currency = currencyFor(user);
    return [say(contact.lang, '✓ I asked {name} to save a card for a {amount} deposit on {title}. I\'ll tell you when it\'s ready, so hold on to the book until then.', { name, title, amount: money(CURRENCIES[currency].suggested, currency) })];
  }
  // The approval already went through, so never let the follow-up look like a failure.
  const asked = await send(contact, 'handover', [name, title, requestId]).then(() => true, (e) => { console.error('agent handover', e.message); return false; });
  return [
    !asked && say(contact.lang, '✓ I told {name} it\'s a yes. Once you\'ve handed the book over, mark it as lent on your Shelf dashboard.', { name }),
    request.requester_phone && say(contact.lang, 'You can reach {name} at {phone}.', { name, phone: request.requester_phone }),
  ].filter(Boolean);
}
