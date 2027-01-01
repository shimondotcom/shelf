// Dewey's conversations, kept to make him better: one row per message, with what the
// person wrote, what he answered, and what it led to ("find_none", "unclear", "photo"…).
// Phone numbers, emails, links and one-time or invite codes are taken out first, and
// photos and recordings aren't kept (a voice note is kept as text). There is no time
// limit: rows are deleted when the person deletes their account (server/extra/deleteMe.js)
// or asks us to. The Privacy page and Dewey's first notice (alerts.js) say all this, so
// change them together.
import { readJoinCode } from '../shared/invites.js';

const MOST = 2000;
// "The door code is 1234#": it opens someone's building, and can turn up in any message.
const DOOR = /((?<!\p{L})(?:code|c[oó]digo|türcode)(?!\p{L})|(?<!\p{L})ה?קוד(?!\p{L})|(?:ال)?(?:كود|رمز)|कोड|密码|密碼)([^\d#*\n]{0,20})[#*]?\d[\d#*]{2,}/giu;

export function scrub(text) {
  const t = String(text || '');
  const code = readJoinCode(t);
  return (code ? t.replace(new RegExp(code, 'gi'), '[code]') : t)
    .replace(/\b(?:SHELF|LOAN)-\w+/gi, '[code]')
    .replace(/(?:https?:\/\/|\bwww\.|\bwa\.me\/|\bshelf\.is\/)\S+/gi, '[link]')
    .replace(DOOR, '$1$2[code]')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\+?\d(?:[\s().-]*\d){6,}/g, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MOST);
}

const words = (r) => (typeof r === 'string' ? r : [r?.image && '[picture]', r?.text || r?.fallback].filter(Boolean).join(' '));

export function learnRow(user, { kind, text, wanted, photos = 0, voice = false, replies = [], shelf = null, suggest = '' }) {
  const said = [photos && `[${photos === 1 ? 'photo' : `${photos} photos`}]`, voice && '[voice note]', scrub(text)].filter(Boolean).join(' ');
  // Scrubbed one by one: a code is only recognised in a message of its own.
  const reply = replies.map(words).map(scrub).filter(Boolean).join('\n').slice(0, 2 * MOST);
  return {
    user_email: String(user.email).toLowerCase(),
    kind,
    lang: user.lang || null,
    ...(said && { said }),
    ...(wanted && { wanted: scrub(wanted) }),
    ...(reply && { reply }),
    ...(suggest && { suggest }), // he suggested a book to borrow, or they took him up on it (suggest.js)
    ...(shelf && { shelf }), // how many books on a photo of a shelf were read, added and left out (shelfPhoto.js)
  };
}
