// Connecting a WhatsApp number to a web account.
//
// The website shows a one-time code (functions/startWhatsAppLink.ts) and opens a chat
// with it filled in. A WhatsApp message can only come from the phone that owns the
// number, so receiving the code here proves the number and the web account belong to
// the same person. Then:
//   - the number is new to Shelf: connected at once
//   - the number has its own WhatsApp-only shelf: ask, then join the two
//   - the number is on another web account: ask, then move it
// We ask before touching an existing account because the message can be prefilled by a
// link someone else sent: a tap alone must not hand over a shelf.
import { randomUUID } from 'node:crypto';
import { createEntities } from '../../lib/entities.js';
import { admin } from '../client.js';
import { readJoinCode } from '../shared/invites.js';
import { readLoanCode } from '../shared/loanLinks.js';
import { carryOver, inviteOnly, waiting } from '../shared/inviteOnly.js';
import { LINK_TTL_MS, newLinkCode, readLinkCode } from '../shared/whatsapp.js';
import { chooseLang, say } from './lang.js';
import { readSignIn } from './signin.js';
import { toEnglish } from './words.js';
import { e164, isPhoneOnlyEmail, linkedUser } from './identity.js';

const db = createEntities(admin);
const APP_URL = process.env.APP_URL || 'https://shelf.is';

const YES = new Set(['yes', 'y', 'yes please', 'yep', 'yeah', 'ok', 'okay', 'sure', 'כן']);
const NO = new Set(['no', 'n', 'nope', 'no thanks', 'לא']);
const DISCONNECT = new Set(['disconnect', 'unlink', 'ניתוק', 'לנתק']);
const plain = (text) => String(toEnglish(text)?.text || text || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

// "sam@example.com" -> "s•••@example.com": enough to recognise your own address.
export function maskEmail(email) {
  const [name, domain] = String(email || '').split('@');
  return `${name.slice(0, 1)}•••@${domain}`;
}

export const linkStore = {
  linkedUser,
  getUser: (id) => db.User.get(id).catch((e) => { if (e.status === 404) return null; throw e; }),
  findCode: async (code) => (await db.WhatsappLinkCode.filter({ code }, null, 1))[0] || null,
  heldCode: async (phone) => (await db.WhatsappLinkCode.filter({ phone }, '-created_date', 1))[0] || null,
  async hold(id, phone) {
    await dropHeld(phone, id);
    await db.WhatsappLinkCode.update(id, { phone });
  },
  async holdNew(userId, phone) {
    await dropHeld(phone);
    await db.WhatsappLinkCode.create({ code: `claim-${randomUUID()}-${newLinkCode()}`, user_id: userId, phone, expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString() });
  },
  dropCode: (id) => db.WhatsappLinkCode.delete(id),
  async link(phone, userId) {
    const before = inviteOnly() ? await linkedUser(phone) : null;
    const { data, error } = await admin.rpc('link_whatsapp', { p_phone: phone, p_user_id: userId });
    if (error) throw new Error(error.message);
    if (before && data.merged) await carryOver(db, before, userId).catch((e) => console.error('agent link: invites', e.message));
    // The joined account's own login, if it ever opened the website.
    if (data.old_auth_user_id) {
      const { error: e } = await admin.auth.admin.deleteUser(data.old_auth_user_id);
      if (e) console.error('agent link: could not delete the old login', e.message);
    }
    return data;
  },
  async unlink(phone, user) {
    await db.WhatsappLink.deleteMany({ phone });
    if (user.phone_number === phone) await db.User.update(user.id, { phone_number: null, phone_type: 'regular' });
  },
};

async function dropHeld(phone, except) {
  for (const row of await db.WhatsappLinkCode.filter({ phone })) {
    if (row.id !== except) await db.WhatsappLinkCode.delete(row.id);
  }
}

const expired = (row) => new Date(row.expires_at).getTime() < Date.now();

async function connect(phone, target, lang, store) {
  try {
    const { merged } = await store.link(phone, target.id);
    const vars = { email: maskEmail(target.email) };
    return [
      merged
        ? say(lang, '✓ Done. Your books from WhatsApp are now on your {email} shelf.', vars)
        : say(lang, '✓ Connected to {email}. Books you send me go on that shelf.', vars),
      waiting(target) && waiting(await store.getUser(target.id))
        ? say(lang, "You're still on the waitlist. I'll text you here when there's room, or a friend's invite link lets you in right away.")
        : say(lang, 'Send me a photo of your books to add them: up to 10 covers or backs, or a whole shelf. (Not your account? Reply "disconnect".)'),
    ].join('\n\n');
  } catch (e) {
    if (/two_subscriptions/.test(e.message)) {
      return say(lang, "Both accounts have Shelf Plus. Cancel one at {url} first, so you don't pay twice, then connect again.", { url: `${APP_URL}/plan` });
    }
    console.error('agent link', e);
    return say(lang, "Sorry, I couldn't connect the accounts. Nothing changed. Try again in a minute.");
  }
}

// -> { reply }     answered here, don't pass the message on
//    { ownShelf }  they turned down the web account; carry on with one of their own
//    {}            not about connecting
export async function handleLinking({ from, text }, store = linkStore) {
  const phone = e164(from);
  const url = `${APP_URL}/connect-whatsapp`;
  const code = readLinkCode(text);
  if (code) {
    const row = await store.findCode(code);
    const target = row && !expired(row) && (!row.phone || row.phone === phone) ? await store.getUser(row.user_id) : null;
    const current = await store.linkedUser(phone);
    // The code itself is in Latin letters, so it says nothing about their language.
    const lang = chooseLang(String(text).replace(/SHELF-\w+/gi, ''), current?.agent_state || {}, target || current || {});
    if (!target || target.disabled) return { reply: say(lang, 'That code has expired. Get a new one at {url}', { url }) };
    if (current?.disabled) return { reply: say(lang, "This number can't be connected.") };
    const to = maskEmail(target.email);
    if (current?.id === target.id) {
      await store.dropCode(row.id);
      return { reply: say(lang, "You're already connected to {email} 🤓", { email: to }) };
    }
    if (!current) return { reply: await connect(phone, target, lang, store) };
    await store.hold(row.id, phone);
    return {
      reply: [
        isPhoneOnlyEmail(current.email)
          ? say(lang, "You already have a shelf here on WhatsApp. Move everything on it to the web account {email}? This can't be undone.", { email: to })
          : say(lang, 'This number is connected to {current}. Switch it to {email}?', { current: maskEmail(current.email), email: to }),
        say(lang, "Reply yes only if that's your account, or no to leave things as they are."),
      ].join('\n\n'),
    };
  }

  const said = plain(text);
  const held = await store.heldCode(phone);
  if (held) {
    const target = expired(held) ? null : await store.getUser(held.user_id);
    const lang = chooseLang(text, {}, target || {});
    if (target && !target.disabled && YES.has(said)) return { reply: await connect(phone, target, lang, store) };
    // Any other message moves on, so a later "yes" about a book can't connect accounts.
    await store.dropCode(held.id);
    if (target && NO.has(said)) return (await store.linkedUser(phone)) ? { reply: say(lang, 'OK, nothing changed.') } : { ownShelf: true };
  }

  if (DISCONNECT.has(said)) {
    const user = await store.linkedUser(phone);
    if (user && !isPhoneOnlyEmail(user.email)) {
      await store.unlink(phone, user);
      return { reply: say(chooseLang(text), 'Disconnected from {email}. Text me again to start a separate shelf, or connect another account at {url}', { email: maskEmail(user.email), url }) };
    }
  }
  return {};
}

// Someone typed this number on their web profile and now it's texting us. Both sides
// have to agree: the profile named the number, and the number's owner says yes.
export async function askAboutClaim({ from, text = '', media = [], audio = [] }, claim, store = linkStore) {
  await store.holdNew(claim.id, e164(from));
  const lang = chooseLang(text, {}, claim);
  return [
    say(lang, "Hi, I'm Dewey 🤓 from Shelf. This number is on the web account {email}. Is that you?", { email: maskEmail(claim.email) }),
    // Their message isn't kept while we ask, and an invite link's "Join …" matters.
    media.length || audio.length || readJoinCode(text) || readLoanCode(text) || readSignIn(text)
      ? say(lang, 'Reply yes to use that shelf here, or no to start a new one. Then send that again.')
      : say(lang, 'Reply yes to use that shelf here, or no to start a new one.'),
  ].join('\n\n');
}
