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

// WhatsApp doesn't deliver marketing templates to US numbers: +1 and a US area code. Canada shares
// the +1 and does get them, so its area codes are here (cnac.ca, December 2026). Any other +1
// number counts as American, because then the email goes out instead of nothing.
const CANADA = new Set(('204 226 236 249 250 257 263 273 289 306 343 354 365 367 368 382 403 416 418 428 431 437 438 450 468 474 506 514 519 548 ' +
  '568 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 851 867 873 879 902 905 942').split(' '));
export const isUsNumber = (address: string) => {
  const m = String(address || '').match(/^(?:whatsapp:)?\+1(\d{3})/);
  return !!m && !CANADA.has(m[1]);
};

// Off on servers without Twilio: the website then hides everything about connecting.
export const deweyEnabled = () => !!(Deno.env.get('TWILIO_ACCOUNT_SID') && Deno.env.get('TWILIO_AUTH_TOKEN'));
