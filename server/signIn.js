// Signing in to the website with WhatsApp.
//
// On a phone, the button opens the chat with "Sign in to Shelf" typed in and Dewey answers
// with a link that signs that phone in.
//
// On a computer, the message in the QR code also carries a request code (LOGIN-…). Dewey
// answers with six digits to type on that computer. The computer is never signed in just
// because the message arrived: someone could forward their own QR code or link, and a tap
// on "send" must not hand them an account. So it takes both halves:
//   - a secret only that browser has. The request code is a hash of it, so nothing is
//     stored until a message arrives, and anyone who sees the QR code can't finish.
//   - the digits, which only go to the phone that sent the message.
// Five tries, ten minutes, one use.
import { createHash, randomInt } from 'node:crypto';
import { createEntities } from '../lib/entities.js';
import { REQUEST_ALPHABET, REQUEST_LENGTH } from '../src/lib/signInRequest.js';
import { admin } from './client.js';

export const SIGN_IN_TTL_MS = 10 * 60 * 1000;
const MAX_TRIES = 5;
const db = createEntities(admin);
const sha = (s) => createHash('sha256').update(s).digest();

const REQUEST = new RegExp(`(?:^|[^A-Z0-9])LOGIN-([${REQUEST_ALPHABET}]{${REQUEST_LENGTH}})(?![A-Z0-9])`);

// The request code can sit anywhere in the message, like the one in shared/whatsapp.ts.
export function readRequest(text) {
  const m = String(text || '').toUpperCase().match(REQUEST);
  return m ? `LOGIN-${m[1]}` : null;
}

export const requestOf = (secret) =>
  `LOGIN-${[...sha(secret).subarray(0, REQUEST_LENGTH)].map((b) => REQUEST_ALPHABET[b % REQUEST_ALPHABET.length]).join('')}`;

// A one-time token that signs this person in. Creates the login on first use; the
// on_auth_user_created trigger connects it to the profile by email.
export async function signInToken(user) {
  let res = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  if (res.error) {
    const created = await admin.auth.admin.createUser({ email: user.email, email_confirm: true, user_metadata: { full_name: user.full_name } });
    if (created.error) throw created.error;
    res = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
    if (res.error) throw res.error;
  }
  return res.data.properties.hashed_token;
}

// Kept in whatsapp_link_codes, without its `phone`: that marks a question Dewey is waiting
// on (agent/link.js).
export const signInStore = {
  find: async (code) => (await db.WhatsappLinkCode.filter({ code }, null, 1))[0] || null,
  async replace(user, row) {
    for (const old of await db.WhatsappLinkCode.filter({ user_id: user.id })) {
      if (old.code.startsWith('LOGIN-')) await db.WhatsappLinkCode.delete(old.id);
    }
    await db.WhatsappLinkCode.create({ ...row, user_id: user.id });
  },
  // True for one caller only, so guesses sent at the same moment are still counted.
  async countTry(row) {
    const { digits, is_new, tries } = row;
    const { data, error } = await admin.from('whatsapp_link_codes').update({ extra: { digits, is_new, tries: tries + 1 } })
      .eq('id', row.id).eq('extra->>tries', String(tries)).select('id');
    if (error) throw error;
    return data.length === 1;
  },
  async take(row) {
    const { data, error } = await admin.from('whatsapp_link_codes').delete().eq('id', row.id).select('id');
    if (error) throw error;
    return data.length === 1;
  },
  getUser: (id) => db.User.get(id).catch((e) => { if (e.status === 404) return null; throw e; }),
  token: signInToken,
};

const expired = (row) => new Date(row.expires_at).getTime() < Date.now();

// The message arrived from this person's phone -> the digits to text back, or null when the
// request belongs to someone else.
export async function answerRequest({ request, user, isNew }, store = signInStore) {
  const row = await store.find(request);
  if (row && row.user_id !== user.id) return null;
  const digits = String(randomInt(1_000_000)).padStart(6, '0');
  await store.replace(user, {
    code: request,
    digits: sha(request + digits).toString('hex'),
    is_new: !!isNew || !!(row?.is_new && !expired(row)),
    tries: 0,
    expires_at: new Date(Date.now() + SIGN_IN_TTL_MS).toISOString(),
  });
  return digits;
}

// The browser sends its secret and the digits typed in.
// -> { status: 'ok', token_hash, is_new } | { status: 'wrong' } | { status: 'expired' }
export async function finishSignIn({ secret, digits }, store = signInStore) {
  if (typeof secret !== 'string' || !/^[0-9a-f]{64}$/.test(secret) || !/^\d{6}$/.test(String(digits))) return { status: 'expired' };
  const request = requestOf(secret);
  const row = await store.find(request);
  if (!row || expired(row) || row.tries >= MAX_TRIES) return { status: 'expired' };
  if (!(await store.countTry(row))) return { status: 'wrong' };
  if (row.digits !== sha(request + digits).toString('hex')) return { status: row.tries + 1 >= MAX_TRIES ? 'expired' : 'wrong' };
  const user = await store.getUser(row.user_id);
  if (!(await store.take(row)) || !user || user.disabled) return { status: 'expired' };
  return { status: 'ok', token_hash: await store.token(user), is_new: !!row.is_new };
}
