// One-time codes that connect a web account to a WhatsApp number (server/agent/link.js).
import { randomInt } from 'node:crypto';

export const LINK_TTL_MS = 30 * 60 * 1000;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const LENGTH = 8;

export const newLinkCode = () => 'SHELF-' + Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

// The code can sit anywhere in the message, so the text around it can be in any language.
export function readLinkCode(text: string): string | null {
  const m = String(text || '').toUpperCase().match(/(?:^|[^A-Z0-9])SHELF-([A-Z0-9]{8})(?![A-Z0-9])/);
  return m ? `SHELF-${m[1]}` : null;
}

export const isPhoneOnly = (email: string) => String(email || '').toLowerCase().endsWith('@phone.shelf.is');

// Dewey's own number, digits only. The website has it too, in src/lib/dewey.js.
export const deweyNumber = () => (Deno.env.get('DEWEY_WHATSAPP_NUMBER') || '12165009420').replace(/\D/g, '');

// Off on servers without Twilio: the website then hides everything about connecting.
export const deweyEnabled = () => !!(Deno.env.get('TWILIO_ACCOUNT_SID') && Deno.env.get('TWILIO_AUTH_TOKEN'));
