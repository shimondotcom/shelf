// Phone numbers as Shelf accounts.
//
// A WhatsApp message can only come from the phone that owns the number, so a
// WhatsApp sender is already verified and gets an account on first message.
// Shelf links people by email everywhere, so a phone-only account gets a
// placeholder address on a domain that never receives mail (see server/email.js).
// The agent texts them a one-tap sign-in link whenever they need the website, and
// they can join this account into a web one (see link.js).
//
// whatsapp_links says which account a number belongs to. users.phone_number is only
// a contact detail someone typed, so it's never enough to act as that account.
import { randomUUID } from 'node:crypto';
import { createEntities } from '../../lib/entities.js';
import { admin } from '../client.js';
import { findUserByTypedPhone } from './deps.js';

export const PHONE_EMAIL_DOMAIN = 'phone.shelf.is';
const APP_URL = process.env.APP_URL || 'https://shelf.is';
const db = createEntities(admin);

export const isWhatsApp = (address) => String(address || '').startsWith('whatsapp:');
export const isPhoneOnlyEmail = (email) => String(email || '').toLowerCase().endsWith(`@${PHONE_EMAIL_DOMAIN}`);

export function e164(address) {
  const digits = String(address || '').replace(/^whatsapp:/, '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
}

// Random, never the number: signed-in members can read owner_email on available books.
export const newPhoneEmail = () => `wa-${randomUUID().replace(/-/g, '').slice(0, 16)}@${PHONE_EMAIL_DOMAIN}`;

// The account this number is proven to belong to, or null.
export async function linkedUser(from) {
  const [link] = await db.WhatsappLink.filter({ phone: e164(from) }, null, 1);
  if (link) return db.User.get(link.user_id);
  // Accounts from before whatsapp_links had the number in their placeholder address.
  const [own] = await db.User.filter({ email: `${e164(from).slice(1)}@${PHONE_EMAIL_DOMAIN}` }, null, 1);
  return own || null;
}

// -> { user, isNew }
//    { user: null, claim }  someone typed this number on their web profile: ask first
//    { user: null }         can't be trusted to sign up (SMS), or a disabled account
// ownShelf: they said the web account isn't theirs, so give the number its own.
export async function resolveSender({ from, profileName, ownShelf = false }) {
  const existing = await linkedUser(from);
  if (existing) return existing.disabled ? { user: null, disabled: true } : { user: existing, isNew: false };
  if (!isWhatsApp(from)) return { user: null };

  if (!ownShelf) {
    const claim = await findUserByTypedPhone(from);
    if (claim && !isPhoneOnlyEmail(claim.email)) {
      const [elsewhere] = await db.WhatsappLink.filter({ user_id: claim.id }, null, 1);
      if (!elsewhere) return { user: null, claim };
    }
  }

  const email = newPhoneEmail();
  const user = await db.User.create({
    email,
    full_name: (profileName || '').trim() || null,
    phone_number: e164(from),
    phone_type: 'whatsapp',
    created_by: email,
    signup_source: 'whatsapp_agent',
  });
  try {
    await db.WhatsappLink.create({ phone: e164(from), user_id: user.id });
  } catch (e) {
    // Two first messages at once: the other one already made the account.
    await db.User.delete(user.id);
    const first = await linkedUser(from);
    if (!first) throw e;
    return { user: first, isNew: false };
  }
  return { user, isNew: true };
}

// A one-tap sign-in link for the website, sent over the chat. Creates the auth
// user on first use; the on_auth_user_created trigger links it to the profile by email.
export async function signInLink(user, next = '/dashboard') {
  let res = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  if (res.error) {
    const created = await admin.auth.admin.createUser({ email: user.email, email_confirm: true, user_metadata: { full_name: user.full_name } });
    if (created.error) throw created.error;
    res = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
    if (res.error) throw res.error;
  }
  const hash = res.data.properties.hashed_token;
  return `${APP_URL}/auth/link?token_hash=${encodeURIComponent(hash)}&next=${encodeURIComponent(next)}`;
}
