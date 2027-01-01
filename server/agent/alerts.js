// The receiving side of Dewey's WhatsApp alerts (sent from functions/shared/whatsappAlerts.ts):
// remembers who wrote and when, STOP / START, and the buttons on a borrow request.
import { nextTime, stoppedAsking } from './reading.js';
import { NUDGE_OFF } from '../shared/nudges.js';
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction } from '../client.js';
import { alertChannel, hasInbox, sendTemplate } from '../shared/whatsappAlerts.js';
import { say, currentLang, detectLang } from './lang.js';
import { warm } from './cheer.js';
import { cardReady } from './deposit.js';
import { setWeeklyList, weeklyListCommand } from './newBooks.js';
import { answerToBookcase } from './bookcaseAsk.js';
import { answerToIdea, setUpdates, updatesCommand } from './adminUpdates.js';
import { readLanguage } from './language.js';
import { toEnglish } from './words.js';
import { userLang } from '../shared/emailLanguage.js';
import { CURRENCIES, currencyFor, depositsEnabled, howKnown, money } from '../shared/deposits.js';
import { runsShelf } from '../shared/household.js';
import { handleShelfButton, shelfButton } from './shareShelf.js';
import { signInLink } from './identity.js';
import { availableBooks } from '../shared/invites.js';
import { askToLeave, readLeaving } from './leaveGroup.js';
import { askForBooks, askToStart, booksToBorrow, notOpenYet } from './groupBooks.js';
import { goalOf } from '../shared/groupGoal.js';
import { publicName } from '../shared/groups.js';
import { holdRequest, mustShare, yourTurn } from './shareFirst.js';

const STOP = /^(\/?stop|stop all|stop alerts|unsubscribe|עצור|עצרו|הסר|הסירו|די)[.!]*$/i;
const START = /^(\/?start|start alerts|unstop|התחל|התחילו)[.!]*$/i;
// Where to get alerts. A bare "both" could answer another question, so it isn't here.
const WHATSAPP = '(?:whats ?app|ווא?טסאפ)';
const EMAIL = '(?:e-?mails?|א?ימייל|מייל)';
const only = (channel) => new RegExp(`^(?:only (?:on |by )?${channel}|${channel} only|רק ב?${channel}|${channel} בלבד)[.!]*$`, 'i');
const CHANNEL = {
  whatsapp: only(WHATSAPP),
  email: only(EMAIL),
  both: new RegExp(`^(?:${WHATSAPP} (?:and |ו)${EMAIL}|${EMAIL} (?:and |ו)${WHATSAPP}|both whats ?app and email)[.!]*$`, 'i'),
};

export const alertCommand = (text) => {
  const t = String(toEnglish(text)?.text || text || '').trim();
  return STOP.test(t) ? 'stop' : START.test(t) ? 'start' : Object.keys(CHANNEL).find((c) => CHANNEL[c].test(t)) || null;
};

// "lend:approve:<request id>" -> { action, requestId }
export function lendButton(payload) {
  const m = String(payload || '').match(/^lend:(approve|reject|handover|deposit):([\w-]+)$/);
  return m ? { action: m[1], requestId: m[2] } : null;
}

// "extend:approve:<request id>" -> { action, requestId }
export function extendButton(payload) {
  const m = String(payload || '').match(/^extend:(approve|reject):([\w-]+)$/);
  return m ? { action: m[1], requestId: m[2] } : null;
}

// "found:free:<find id>" -> { free, id }. Someone found their book on a public bookshelf
// (functions/shared/homeStickers.ts).
export function foundButton(payload) {
  const m = String(payload || '').match(/^found:(free|keep):([\w-]+)$/);
  return m ? { free: m[1] === 'free', id: m[2] } : null;
}

async function handleFoundButton({ user, contact }, { free, id }, { invoke }) {
  const { lang } = contact;
  try {
    const { data } = await invoke('homeSticker', { action: 'answer', find_id: id, free }, { actorEmail: user.email });
    const title = data?.title || 'the book';
    return [free ? warm(lang, say(lang, '✓ "{title}" is a free book now, and off your shelf. Whoever has it can keep it or pass it on.', { title }), 'kind')
      : say(lang, 'OK, it\'s still yours. Whoever scans the sticker in "{title}" now sees that you want it back, and can leave you a message.', { title })];
  } catch (e) {
    console.error('agent found button', e.message);
    return [e.status === 409 ? say(lang, 'That book is lent out right now. Mark it as returned first, and then you can give it away.')
      : e.status === 403 || e.status === 404 ? say(lang, 'That\'s already been taken care of.')
        : say(lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
}

// Someone asked to keep a book longer. handleExtensionRequest checks who is answering.
async function handleExtendButton({ user, contact }, { action, requestId }, { entities, invoke }) {
  const request = await entities.ExtensionRequest.get(requestId).catch(() => null);
  if (!request) return [say(contact.lang, 'I can\'t find that request anymore.')];
  try {
    const { data } = await invoke('handleExtensionRequest', { action, extensionRequestId: requestId }, { actorEmail: user.email });
    if (data?.alreadyHandled) return [say(contact.lang, 'That\'s already been taken care of.')];
  } catch (e) {
    console.error('agent extend button', action, e.message);
    return [e.status === 403 || e.status === 404 ? say(contact.lang, 'I can\'t find that request anymore.') : say(contact.lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
  const vars = { name: request.borrower_name || 'them', title: request.book_title };
  return [action === 'approve' ? warm(contact.lang, say(contact.lang, '✓ {name} can keep {title} longer. I let them know.', vars), 'kind') : say(contact.lang, 'OK, I let {name} know the due date for {title} stays the same.', vars)];
}

// "friend:accept:<connection id>" -> { action, connectionId }
export function friendButton(payload) {
  const m = String(payload || '').match(/^friend:(accept|decline):([\w-]+)$/);
  return m ? { action: m[1], connectionId: m[2] } : null;
}

// Someone asked to be friends. respondFriendRequest checks who is answering.
export async function handleFriendButton({ user, contact }, { action, connectionId }, { entities, invoke }) {
  const request = await entities.Connection.get(connectionId).catch(() => null);
  if (!request) return [say(contact.lang, 'I can\'t find that request anymore.')];
  try {
    const { data } = await invoke('respondFriendRequest', { connection_id: connectionId, action }, { actorEmail: user.email });
    if (data?.alreadyHandled) return [say(contact.lang, 'That\'s already been taken care of.')];
  } catch (e) {
    console.error('agent friend button', action, e.message);
    return [e.status === 404 ? say(contact.lang, 'I can\'t find that request anymore.') : say(contact.lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
  const vars = { name: publicName(request.requester_name, 'them') };
  return [action === 'accept' ? warm(contact.lang, say(contact.lang, '✓ You and {name} are friends now, and can see each other\'s books.', vars), 'friends') : say(contact.lang, 'OK, {name} won\'t see your books.', vars)];
}

// "group:accept:<invitation id>" -> { action, invitationId }
export function groupButton(payload) {
  const m = String(payload || '').match(/^group:(accept|decline):([\w-]+)$/);
  return m ? { action: m[1], invitationId: m[2] } : null;
}

// A friend invited them to a group. joinLendingGroup takes whoever has the token, so this
// checks that the invitation is theirs.
export async function handleGroupButton({ user, contact }, { action, invitationId }, { entities, invoke }) {
  const invitation = await entities.GroupInvitation.get(invitationId).catch(() => null);
  if (!invitation || invitation.invited_email !== user.email.toLowerCase()) return [say(contact.lang, 'I can\'t find that request anymore.')];
  if (invitation.status !== 'pending') return [say(contact.lang, 'That\'s already been taken care of.')];
  try {
    await invoke('joinLendingGroup', { action: `${action}_invite`, token: invitation.token }, { actorEmail: user.email });
  } catch (e) {
    console.error('agent group button', action, e.message);
    return [e.status === 404 ? say(contact.lang, 'I can\'t find that request anymore.') : say(contact.lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
  const vars = { name: invitation.group_name };
  if (action !== 'accept') return [say(contact.lang, 'OK, you won\'t join {name}.', vars)];
  const [goal, { books }, own] = await Promise.all([
    goalOf(entities, invitation.group_id),
    availableBooks(entities, user, { group: { id: invitation.group_id, name: invitation.group_name } }),
    entities.Book.filter({ owner_email: user.email }, null, 1),
  ]);
  const joined = warm(contact.lang, `${say(contact.lang, '✓ You\'re in {name} now.', vars)} ${goal ? notOpenYet(contact.lang, goal) : booksToBorrow(contact.lang, books.length)}`, 'friends');
  return [own.length ? joined : `${joined}\n\n${goal ? askToStart(contact.lang) : askForBooks(contact.lang, books.length)}`];
}

// Someone asks to join a group they run. respondGroupJoinRequest checks who is answering.
async function handleRequestButton({ user, contact }, id, yes, { entities, invoke }) {
  const { lang } = contact;
  const request = await entities.GroupJoinRequest.get(id).catch(() => null);
  if (!request) return [say(lang, 'I can\'t find that request anymore.')];
  try {
    await invoke('respondGroupJoinRequest', { request_id: id, action: yes ? 'approve' : 'decline' }, { actorEmail: user.email });
  } catch (e) {
    console.error('agent group request button', e.message);
    return [e.status === 409 ? say(lang, 'That\'s already been taken care of.')
      : e.status === 403 || e.status === 404 ? say(lang, 'I can\'t find that request anymore.') : say(lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
  const vars = { name: say(lang, publicName(request.requester_name, 'A member')), group: request.group_name };
  return [yes ? warm(lang, say(lang, '✓ {name} is in {group} now.', vars), 'friends') : say(lang, "OK, {name} won't join {group}.", vars)];
}

// They'd rather not be in a group. A tap can be an accident, so he asks first (leaveGroup.js).
async function handleLeaveButton({ user, contact }, id, { entities }) {
  const membership = await entities.GroupMembership.get(id).catch(() => null);
  if (!membership || membership.user_email !== user.email.toLowerCase()) return [say(contact.lang, 'I can\'t find that request anymore.')];
  if (membership.status !== 'active') return [say(contact.lang, 'That\'s already been taken care of.')];
  return [await askToLeave({ user, contact }, membership, entities)];
}

// "Ask to borrow" on a book they asked Dewey to look out for (sendWishAlerts).
async function handleWishButton({ user, contact }, id, { entities, invoke }) {
  const wish = await entities.BookWish.get(id).catch(() => null);
  if (!wish || wish.user_email !== user.email.toLowerCase()) return [say(contact.lang, 'I can\'t find that request anymore.')];
  const { books } = await availableBooks(entities, user);
  const book = books.find((b) => b.book_id === wish.book_id);
  if (!book) {
    await entities.BookWish.update(wish.id, { found_at: null }); // look for another copy
    return [say(contact.lang, "{title} isn't free anymore. I'll keep looking.", { title: wish.title })];
  }
  try {
    const { data } = await invoke('requestBook', {
      book_id: book.book_id, borrower_name: user.full_name || user.username || 'A Shelf member', borrower_email: user.email,
      ...(book.source === 'group' && { group_id: book.group_id }),
    }, { actorEmail: user.email });
    if (data?.error) throw new Error(data.error);
  } catch (e) {
    if (mustShare(e)) {
      const { agent_state } = await entities.User.get(user.id);
      await entities.User.update(user.id, { agent_state: { ...holdRequest(agent_state || {}, book, Date.now()), offer: null } });
      return [yourTurn(contact.lang, { ...book, owner: say(contact.lang, book.owner) })];
    }
    console.error('agent wish button', e.message);
    return [say(contact.lang, "Sorry, I couldn't send that: {error}", { error: e.message })];
  }
  return [warm(contact.lang, say(contact.lang, "✓ Asked {owner} for {title}. They'll say yes or no, and you'll hear back.", { owner: say(contact.lang, book.owner), title: book.title.split(':')[0] }), 'asked')];
}

// "deposit:card:<deposit id>" -> { step, depositId }
export function depositButton(payload) {
  const m = String(payload || '').match(/^deposit:(card|back|returned|see):([\w-]+)$/);
  return m ? { step: m[1], depositId: m[2] } : null;
}

const db = createEntities(admin);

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
    if (step === 'see') {
      return [say(contact.lang, 'See the photo and answer here (the link signs you in, so don\'t share it): {link}', { link: await link(user, `/deposit/${d.id}`) })];
    }
    if (step === 'back') {
      if (d.claim_kind === 'damage' || !['active', 'claimed', 'disputed', 'charge_failed'].includes(d.status)) return [say(contact.lang, 'That\'s already been taken care of.')];
      await invoke('returnBook', { book_id: d.book_id }, { actorEmail: user.email });
      const back = say(contact.lang, '✓ "{title}" is back on your shelf and the deposit is released.', { title: d.book_title });
      return [d.covers_damage ? `${back}\n${say(contact.lang, 'If it came back badly damaged, text "damaged" within a week.')}` : back];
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
  const lang = readLanguage(inbound.text, {}, user)?.lang || toEnglish(inbound.text, currentLang({}, user))?.lang || detectLang(inbound.text, currentLang({}, user));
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

// Two short sentences under someone's first reply. The Privacy page has the rest.
const alertsText = (lang) => say(lang, "I'll message you here about borrow requests and due dates. Text STOP to turn that off.");
const keepsText = (lang) => say(lang, "I remember our chats, to help you and so the Shelf team can improve me. Ask me to forget them any time.");

export async function firstNotice(contact, user, { entities = db } = {}) {
  const channel = alertChannel(user);
  const alerts = !contact.stopped_at && channel !== 'email' && await sayOnce(`notice:${contact.address}`, contact, entities);
  // A new id when what we keep changes, so people already told hear the new version.
  const keeps = await sayOnce(`keeps-memory:${contact.address}`, contact, entities);
  return [
    alerts && [alertsText(contact.lang), channel === 'both' && choice(contact.lang)].filter(Boolean).join(' '),
    keeps && keepsText(contact.lang),
  ].filter(Boolean).join(' ') || null;
}

// Puts the notice in one of the replies, so it isn't one more message. WhatsApp allows
// 1,024 characters with a picture or buttons.
export function withNotice(replies, notice) {
  if (!notice) return replies;
  // A message to forward (an invite link) goes out as it is; the one before it explains it.
  // Neither does one with buttons, whose wording is fixed.
  const plain = (r) => typeof r === 'string' && !r.includes('/join/');
  const at = replies.length - 1 - [...replies].reverse().findIndex((r) => plain(r) || (r.text && !r.template));
  const reply = replies[at];
  const put = (r) => replies.map((old, i) => (i === at ? r : old));
  if (typeof reply === 'string' && reply.length + notice.length < 1500) return put(`${reply}\n\n${notice}`);
  if (reply?.text && reply.text.length + notice.length < 1000) return put({ ...reply, text: `${reply.text}\n\n${notice}` });
  return [...replies, notice];
}

const choice = (lang) => say(lang, 'You get these by email too. To get them in one place, text "WhatsApp only" or "email only".');

// STOP, START, and where to send alerts. Email keeps going when WhatsApp is turned off.
async function changeAlerts({ user, contact }, command, entities) {
  const { lang } = contact;
  const stopWhatsApp = (stopped_at) => entities.WhatsappContact.update(contact.id, { stopped_at });
  const setChannel = (alert_channel) => entities.User.update(user.id, { alert_channel });
  const byEmail = hasInbox(user.email);
  if (command === 'stop') {
    await stopWhatsApp(new Date().toISOString());
    return [say(lang, 'OK, I won\'t message you first anymore. You can still text me any time. Text START to turn alerts back on.'),
      byEmail && say(lang, 'Borrow requests and due dates will still come by email.')];
  }
  if (command === 'start') {
    await stopWhatsApp(null);
    const channel = alertChannel(user) === 'whatsapp' ? 'whatsapp' : 'both';
    if (user.alert_channel === 'email') await setChannel(channel);
    return [say(lang, 'Alerts are back on. I\'ll message you about borrow requests and due dates. Text STOP to turn them off.'),
      channel === 'both' && choice(lang)];
  }
  if (!byEmail) return [say(lang, 'I don\'t have an email address for you, so I can only message you here. Text STOP to turn alerts off.')];
  await setChannel(command);
  if (command === 'email') return [say(lang, 'OK, borrow requests and due dates will come only by email. You can still text me any time. To get them here too, text "WhatsApp and email".')];
  await stopWhatsApp(null);
  return [command === 'whatsapp'
    ? say(lang, 'OK, borrow requests and due dates will come only here. Some messages, like requests for more time and deposits, still come by email. To go back to both, text "WhatsApp and email".')
    : say(lang, 'OK, borrow requests and due dates will come both here and by email.')];
}

// Handles STOP, START, the choice of channel and taps on alert buttons. Returns the texts to send back, or
// null when the message is for the usual conversation.
export async function handleAlertReply({ user, contact, text, payload }, { entities = db, invoke = invokeFunction, send = sendTemplate, link = signInLink, storage = admin.storage } = {}) {
  const leftOrBack = await readLeaving({ user, contact, text, payload }, entities);
  if (leftOrBack) return [leftOrBack];

  const command = alertCommand(text);
  if (command) return [(await changeAlerts({ user, contact }, command, entities)).filter(Boolean).join(' ')];

  const weeklyList = payload === 'books:stop' ? 'books_off' : weeklyListCommand(text);
  if (weeklyList) return [await setWeeklyList({ ...user, lang: contact.lang }, weeklyList, entities)];

  const updates = updatesCommand(user, text, payload);
  if (updates) return [await setUpdates(user, contact.lang, updates, entities)];

  const onIdea = await answerToIdea(user, contact.lang, text, payload, entities);
  if (onIdea) return [onIdea];

  const onBookcase = await answerToBookcase(user, contact.lang, text, payload, entities, storage);
  if (onBookcase) return [onBookcase];

  const onDeposit = depositButton(payload);
  if (onDeposit) return handleDepositButton({ user, contact }, onDeposit, { entities, invoke, link });

  const onFriend = friendButton(payload);
  if (onFriend) return handleFriendButton({ user, contact }, onFriend, { entities, invoke });

  const onShelf = shelfButton(payload);
  if (onShelf) return handleShelfButton({ user, contact }, onShelf, { invoke });

  const onGroup = groupButton(payload);
  if (onGroup) return handleGroupButton({ user, contact }, onGroup, { entities, invoke });

  const asking = String(payload || '').match(/^group:(yes|no):([\w-]+)$/);
  if (asking) return handleRequestButton({ user, contact }, asking[2], asking[1] === 'yes', { entities, invoke });

  const leaving = String(payload || '').match(/^group:leave:([\w-]+)$/);
  if (leaving) return handleLeaveButton({ user, contact }, leaving[1], { entities });

  const onFound = foundButton(payload);
  if (onFound) return handleFoundButton({ user, contact }, onFound, { invoke });

  const onExtend = extendButton(payload);
  if (onExtend) return handleExtendButton({ user, contact }, onExtend, { entities, invoke });

  if (payload === 'reading:stop') {
    await entities.User.update(user.id, { reading_nudge: NUDGE_OFF });
    return [stoppedAsking(contact.lang)];
  }
  if (payload === 'reading:later') {
    const { reading_nudge: nudge } = await entities.User.get(user.id);
    if (nudge?.missed) await entities.User.update(user.id, { reading_nudge: { ...nudge, missed: 0 } }); // they answered
    return [nextTime(contact.lang)];
  }

  if (payload === 'week:stop') {
    await entities.User.update(user.id, { reading_week: null });
    return [say(contact.lang, 'OK, no more weekly summary. Ask me any time how much you read.')];
  }

  const wish = String(payload || '').match(/^wish:ask:([\w-]+)$/);
  if (wish) return handleWishButton({ user, contact }, wish[1], { entities, invoke });

  const button = lendButton(payload);
  if (!button) return null;
  const { action, requestId } = button;
  const request = await entities.LendingRequest.get(requestId).catch(() => null);
  if (!request) return [say(contact.lang, 'I can\'t find that request anymore.')];
  // It ended before they answered (shared/borrowRequests.ts).
  if (request.status === 'cancelled' && request.unanswered && await runsShelf(entities, user, request.owner_email)) {
    return [say(contact.lang, 'That request was cancelled, because it waited too long for an answer. {name} can ask for "{title}" again.', { name: publicName(request.requester_name, 'A member'), title: request.book_title || 'the book' })];
  }
  // Someone who only came through their invite link, or asked as a reader nearby: know.js asks about them first.
  if (action === 'approve' && request.status === 'pending' && depositsEnabled() && await runsShelf(entities, user, request.owner_email)
    && ['unsure', 'unknown', ...(request.nearby ? ['stranger'] : [])].includes(await howKnown(entities, user.email, request.requester_email))) return null;
  let lent = false;
  let ready = false; // the deposit is on a card they already saved
  try {
    // respondLendingRequest checks that this person owns the book.
    // "Ask for a deposit" is an approval with the usual amount.
    const deposit = action === 'deposit' ? CURRENCIES[currencyFor(user)].suggested : 0;
    const { data } = await invoke('respondLendingRequest', deposit
      ? { request_id: requestId, action: 'approve', deposit_amount: deposit / 100 }
      : { request_id: requestId, action }, { actorEmail: user.email }) || {};
    lent = data?.status === 'lent';
    ready = !!data?.card_ready;
  } catch (e) {
    console.error('agent lend button', action, e.message);
    return [e.status === 409 ? say(contact.lang, 'That request was already answered, or the book is lent out.')
      : e.status === 403 || e.status === 404 ? say(contact.lang, 'I can\'t find that request anymore.')
        : say(contact.lang, 'Sorry, that didn\'t work. Try again in a minute.')];
  }
  const name = request.requester_name || 'them';
  const title = request.book_title || 'the book';
  if (action === 'reject') return [say(contact.lang, 'OK, I let {name} know you can\'t lend "{title}" right now.', { name, title })];
  if (action === 'handover' || lent) return [warm(contact.lang, say(contact.lang, '✓ "{title}" is marked as lent to {name}.', { name, title }), 'lend')];
  if (action === 'deposit' && !ready) {
    const currency = currencyFor(user);
    return [say(contact.lang, '✓ I asked {name} to save a card for a {amount} deposit on {title}. I\'ll tell you when it\'s ready, so hold on to the book until then.', { name, title, amount: money(CURRENCIES[currency].suggested, currency) })];
  }
  // How they'd like to hand it over: the buttons are answered in handover.js.
  // The approval already went through, so never let the follow-up look like a failure.
  const asked = await send(contact, ready ? 'handover_unknown' : 'handover', [name, title, requestId]).then(() => true, (e) => { console.error('agent handover', e.message); return false; });
  return [
    ready && cardReady(contact.lang, name, money(CURRENCIES[currencyFor(user)].suggested, currencyFor(user))),
    !asked && warm(contact.lang, say(contact.lang, '✓ I told {name} it\'s a yes. Once you\'ve handed the book over, mark it as lent on your Shelf dashboard.', { name }), 'approve'),
    !asked && request.requester_phone && say(contact.lang, 'You can reach {name} at {phone}.', { name, phone: request.requester_phone }),
  ].filter(Boolean);
}
