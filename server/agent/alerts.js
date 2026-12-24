// The receiving side of Dewey's WhatsApp alerts (sent from functions/shared/whatsapp.ts):
// remembers who wrote and when, STOP / START, and the buttons on a borrow request.
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction } from '../client.js';
import { sendTemplate } from '../shared/whatsapp.js';
import { userLang } from '../shared/emailLanguage.js';
import { CURRENCIES, currencyFor, money } from '../shared/deposits.js';
import { signInLink } from './identity.js';

const STOP = /^(stop|stop all|stop alerts|unsubscribe|עצור|עצרו|הסר|הסירו|די)[.!]*$/i;
const START = /^(start|start alerts|unstop|התחל|התחילו)[.!]*$/i;

const TEXT = {
  en: {
    notice: "I'll also message you here when someone asks for one of your books, answers your request, or a book is due back. Text STOP any time to turn that off.",
    stopped: "OK, I won't message you first anymore. You can still text me any time. Text START to turn alerts back on.",
    started: "Alerts are back on. I'll message you about borrow requests and due dates. Text STOP to turn them off.",
    approved: "✓ I told {name} it's a yes. Once you've handed the book over, mark it as lent on your Shelf dashboard.",
    declined: 'OK, I let {name} know you can\'t lend "{title}" right now.',
    contact: 'You can reach {name} at {phone}.',
    lent: '✓ "{title}" is marked as lent to {name}.',
    handled: 'That request was already answered, or the book is lent out.',
    gone: "I can't find that request anymore.",
    deposit: '✓ I asked {name} to save a card for a {amount} deposit. I\'ll tell you when it\'s ready, so hold on to the book until then.',
    card: 'Save your card here (the link signs you in, so don\'t share it): {link}',
    back: '✓ "{title}" is back on your shelf and the deposit is released.',
    returned: 'OK, I\'ve passed that on. Your card won\'t be charged unless a person has looked into it.',
    moved: 'That\'s already been taken care of.',
    failed: "Sorry, that didn't work. Try again in a minute.",
  },
  he: {
    notice: 'אכתוב לך כאן גם כשמבקשים ממך ספר, כשעונים לבקשה שלך או כשצריך להחזיר ספר. כדי להפסיק, כתבו "עצור" בכל שלב.',
    stopped: 'בסדר, לא אכתוב יותר ביוזמתי. תמיד אפשר לכתוב לי. כדי לחזור לקבל עדכונים כתבו "התחל".',
    started: 'העדכונים חזרו לפעול. אכתוב לך על בקשות השאלה ומועדי החזרה. כדי להפסיק כתבו "עצור".',
    approved: '✓ הודעתי ל-{name} שאישרת. אחרי שהספר יימסר, אפשר לסמן אותו כמושאל בלוח הבקרה ב-Shelf.',
    declined: 'בסדר, הודעתי ל-{name} שאי אפשר להשאיל את "{title}" כרגע.',
    contact: 'אפשר ליצור קשר עם {name} במספר {phone}.',
    lent: '✓ "{title}" מסומן כמושאל ל-{name}.',
    handled: 'כבר ענו לבקשה הזאת, או שהספר מושאל.',
    gone: 'הבקשה הזאת כבר לא קיימת.',
    deposit: '✓ ביקשתי מ-{name} לשמור כרטיס לפיקדון של {amount}. אעדכן כשזה מוכן, ועד אז כדאי לא למסור את הספר.',
    card: 'אפשר לשמור את הכרטיס כאן (הקישור מחבר לחשבון, אז לא כדאי לשתף אותו): {link}',
    back: '✓ "{title}" חזר למדף והפיקדון שוחרר.',
    returned: 'בסדר, העברתי את זה הלאה. הכרטיס לא יחויב לפני שאדם יבדוק.',
    moved: 'זה כבר טופל.',
    failed: 'סליחה, זה לא עבד. נסו שוב בעוד דקה.',
  },
};
const say = (lang, key, vars = {}) => TEXT[lang][key].replace(/\{(\w+)\}/g, (_, k) => (lang === 'he' && k !== 'link' ? `\u2068${vars[k]}\u2069` : vars[k]));

export const alertCommand = (text) => {
  const t = String(text || '').trim();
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

// Buttons on the deposit messages. The functions they call check who is asking.
async function handleDepositButton({ user, contact }, { step, depositId }, { entities, invoke, link }) {
  const d = await entities.Deposit.get(depositId).catch(() => null);
  const me = user.email.toLowerCase();
  if (!d || me !== (step === 'back' ? d.lender_email : d.borrower_email)) return [say(contact.lang, 'gone')];
  try {
    if (step === 'card') {
      if (d.status !== 'requested') return [say(contact.lang, 'moved')];
      return [say(contact.lang, 'card', { link: await link(user, `/deposit/${d.id}`) })];
    }
    if (step === 'back') {
      if (!['active', 'claimed', 'disputed', 'charge_failed'].includes(d.status)) return [say(contact.lang, 'moved')];
      await invoke('returnBook', { book_id: d.book_id }, { actorEmail: user.email });
      return [say(contact.lang, 'back', { title: d.book_title })];
    }
    await invoke('depositAction', { deposit_id: d.id, action: 'returned' }, { actorEmail: user.email });
    return [say(contact.lang, 'returned')];
  } catch (e) {
    console.error('agent deposit button', step, e.message);
    return [say(contact.lang, e.status === 409 ? 'moved' : 'failed')];
  }
}

// Records that this number wrote. Writing in Hebrew counts as preferring it until
// the person picks a language on the website.
export async function noteInbound(user, inbound, { entities = db } = {}) {
  const hebrew = /[א-ת]/.test(inbound.text) && !/[a-z]/i.test(inbound.text);
  const now = new Date().toISOString();
  const patch = { sender: inbound.to, user_email: user.email.toLowerCase(), last_inbound_at: now, ...(hebrew && { lang: 'he' }) };
  const [known] = await entities.WhatsappContact.filter({ address: inbound.from }, null, 1);
  const contact = known
    ? await entities.WhatsappContact.update(known.id, patch)
    : await entities.WhatsappContact.create({ address: inbound.from, ...patch });
  return { ...contact, lang: user.locale ? userLang(user) : contact.lang || 'en' };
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
  return say(contact.lang, 'notice');
}

// Handles STOP, START and taps on alert buttons. Returns the texts to send back, or
// null when the message is for the usual conversation.
export async function handleAlertReply({ user, contact, text, payload }, { entities = db, invoke = invokeFunction, send = sendTemplate, link = signInLink } = {}) {
  const command = alertCommand(text);
  if (command) {
    await entities.WhatsappContact.update(contact.id, { stopped_at: command === 'stop' ? new Date().toISOString() : null });
    return [say(contact.lang, command === 'stop' ? 'stopped' : 'started')];
  }

  const onDeposit = depositButton(payload);
  if (onDeposit) return handleDepositButton({ user, contact }, onDeposit, { entities, invoke, link });

  const button = lendButton(payload);
  if (!button) return null;
  const { action, requestId } = button;
  const request = await entities.LendingRequest.get(requestId).catch(() => null);
  if (!request) return [say(contact.lang, 'gone')];
  try {
    // respondLendingRequest checks that this person owns the book.
    // "Ask for a deposit" is an approval with the usual amount.
    const deposit = action === 'deposit' ? CURRENCIES[currencyFor(user)].suggested : 0;
    await invoke('respondLendingRequest', deposit
      ? { request_id: requestId, action: 'approve', deposit_amount: deposit / 100 }
      : { request_id: requestId, action }, { actorEmail: user.email });
  } catch (e) {
    console.error('agent lend button', action, e.message);
    return [say(contact.lang, e.status === 409 ? 'handled' : e.status === 403 || e.status === 404 ? 'gone' : 'failed')];
  }
  const name = request.requester_name || 'them';
  const title = request.book_title || 'the book';
  if (action === 'reject') return [say(contact.lang, 'declined', { name, title })];
  if (action === 'handover') return [say(contact.lang, 'lent', { name, title })];
  if (action === 'deposit') {
    const currency = currencyFor(user);
    return [say(contact.lang, 'deposit', { name, amount: money(CURRENCIES[currency].suggested, currency) })];
  }
  // The approval already went through, so never let the follow-up look like a failure.
  const asked = await send(contact, 'handover', [name, title, requestId]).then(() => true, (e) => { console.error('agent handover', e.message); return false; });
  return [
    !asked && say(contact.lang, 'approved', { name }),
    request.requester_phone && say(contact.lang, 'contact', { name, phone: request.requester_phone }),
  ].filter(Boolean);
}
