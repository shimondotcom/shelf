// Phone numbers as Shelf accounts.
//
// A WhatsApp message can only come from the phone that owns the number, so a
// WhatsApp sender is already verified and gets an account on first message.
// Shelf links people by email everywhere, so a phone-only account gets a
// placeholder address on a domain that never receives mail (see server/email.js).
// The person can add a real email later; until then the agent texts them a
// one-tap sign-in link whenever they need the website.
import { createEntities } from '../../lib/entities.js';
import { admin } from '../base44.js';
import { findUserByPhone } from './deps.js';

export const PHONE_EMAIL_DOMAIN = 'phone.shelf.is';
const APP_URL = process.env.APP_URL || 'https://shelf.is';
const db = createEntities(admin);

export const isWhatsApp = (address) => String(address || '').startsWith('whatsapp:');
export const isPhoneOnlyEmail = (email) => String(email || '').toLowerCase().endsWith(`@${PHONE_EMAIL_DOMAIN}`);

export function e164(address) {
  const digits = String(address || '').replace(/^whatsapp:/, '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
}

export function phoneEmail(address) {
  return `${e164(address).slice(1)}@${PHONE_EMAIL_DOMAIN}`;
}

// -> { user, isNew } or { user: null } when the sender can't be trusted to sign up.
export async function resolveSender({ from, profileName }) {
  const existing = await findUserByPhone(from);
  if (existing) return { user: existing, isNew: false };
  if (!isWhatsApp(from)) return { user: null };

  const email = phoneEmail(from);
  const [again] = await db.User.filter({ email }, null, 1); // a phone-only account whose number was edited
  if (again) return { user: again, isNew: false };

  const user = await db.User.create({
    email,
    full_name: (profileName || '').trim() || null,
    phone_number: e164(from),
    phone_type: 'whatsapp',
    created_by: email,
    signup_source: 'whatsapp_agent',
  });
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
