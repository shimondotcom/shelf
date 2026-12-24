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
import { LINK_TTL_MS, newLinkCode, readLinkCode } from '../shared/whatsapp.js';
import { e164, isPhoneOnlyEmail, linkedUser } from './identity.js';

const db = createEntities(admin);
const APP_URL = process.env.APP_URL || 'https://shelf.is';

const YES = new Set(['yes', 'y', 'yes please', 'yep', 'yeah', 'ok', 'okay', 'sure', 'כן']);
const NO = new Set(['no', 'n', 'nope', 'no thanks', 'לא']);
const DISCONNECT = new Set(['disconnect', 'unlink']);
const plain = (text) => String(text || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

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
    const { data, error } = await admin.rpc('link_whatsapp', { p_phone: phone, p_user_id: userId });
    if (error) throw new Error(error.message);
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

async function connect(phone, target, store) {
  try {
    const { merged } = await store.link(phone, target.id);
    const done = merged
      ? `✓ Done. Your books from WhatsApp are now on your ${maskEmail(target.email)} shelf.`
      : `✓ Connected to ${maskEmail(target.email)}. Books you send me go on that shelf.`;
    return `${done}\n\nSend me a photo of the backs of about 6 books, barcodes showing, to add them. (Not your account? Reply "disconnect".)`;
  } catch (e) {
    if (/two_subscriptions/.test(e.message)) {
      return `Both accounts have Shelf Plus. Cancel one at ${APP_URL}/plan first, so you don't pay twice, then connect again.`;
    }
    console.error('agent link', e);
    return "Sorry, I couldn't connect the accounts. Nothing changed. Try again in a minute.";
  }
}

// -> { reply }     answered here, don't pass the message on
//    { ownShelf }  they turned down the web account; carry on with one of their own
//    {}            not about connecting
export async function handleLinking({ from, text }, store = linkStore) {
  const phone = e164(from);
  const code = readLinkCode(text);
  if (code) {
    const row = await store.findCode(code);
    const target = row && !expired(row) && (!row.phone || row.phone === phone) ? await store.getUser(row.user_id) : null;
    if (!target || target.disabled) return { reply: `That code has expired. Get a new one at ${APP_URL}/connect-whatsapp` };
    const current = await store.linkedUser(phone);
    if (current?.disabled) return { reply: "This number can't be connected." };
    if (current?.id === target.id) {
      await store.dropCode(row.id);
      return { reply: `You're already connected to ${maskEmail(target.email)} 🤓` };
    }
    if (!current) return { reply: await connect(phone, target, store) };
    await store.hold(row.id, phone);
    return {
      reply: isPhoneOnlyEmail(current.email)
        ? `You already have a shelf here on WhatsApp. Move everything on it to the web account ${maskEmail(target.email)}? This can't be undone.\n\nReply yes only if that's your account, or no to leave things as they are.`
        : `This number is connected to ${maskEmail(current.email)}. Switch it to ${maskEmail(target.email)}?\n\nReply yes only if that's your account, or no to leave things as they are.`,
    };
  }

  const said = plain(text);
  const held = await store.heldCode(phone);
  if (held) {
    const target = expired(held) ? null : await store.getUser(held.user_id);
    if (target && !target.disabled && YES.has(said)) return { reply: await connect(phone, target, store) };
    // Any other message moves on, so a later "yes" about a book can't connect accounts.
    await store.dropCode(held.id);
    if (target && NO.has(said)) return (await store.linkedUser(phone)) ? { reply: 'OK, nothing changed.' } : { ownShelf: true };
  }

  if (DISCONNECT.has(said)) {
    const user = await store.linkedUser(phone);
    if (user && !isPhoneOnlyEmail(user.email)) {
      await store.unlink(phone, user);
      return { reply: `Disconnected from ${maskEmail(user.email)}. Text me again to start a separate shelf, or connect another account at ${APP_URL}/connect-whatsapp` };
    }
  }
  return {};
}

// Someone typed this number on their web profile and now it's texting us. Both sides
// have to agree: the profile named the number, and the number's owner says yes.
export async function askAboutClaim({ from, media = [], audio = [] }, claim, store = linkStore) {
  await store.holdNew(claim.id, e164(from));
  const again = media.length || audio.length ? ' Then send that again.' : '';
  return `Hi, I'm Dewey 🤓 from Shelf. This number is on the web account ${maskEmail(claim.email)}. Is that you?\n\nReply yes to use that shelf here, or no to start a new one.${again}`;
}
