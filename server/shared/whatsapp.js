import { randomInt } from "node:crypto";
const LINK_TTL_MS = 30 * 60 * 1e3;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LENGTH = 8;
const newLinkCode = () => "SHELF-" + Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
function readLinkCode(text) {
  const m = String(text || "").toUpperCase().match(/(?:^|[^A-Z0-9])SHELF-([A-Z0-9]{8})(?![A-Z0-9])/);
  return m ? `SHELF-${m[1]}` : null;
}
const isPhoneOnly = (email) => String(email || "").toLowerCase().endsWith("@phone.shelf.is");
const deweyNumber = () => (Deno.env.get("DEWEY_WHATSAPP_NUMBER") || "12165009420").replace(/\D/g, "");
const CANADA = new Set("204 226 236 249 250 257 263 273 289 306 343 354 365 367 368 382 403 416 418 428 431 437 438 450 468 474 506 514 519 548 568 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 851 867 873 879 902 905 942".split(" "));
const isUsNumber = (address) => {
  const m = String(address || "").match(/^(?:whatsapp:)?\+1(\d{3})/);
  return !!m && !CANADA.has(m[1]);
};
const deweyEnabled = () => !!(Deno.env.get("TWILIO_ACCOUNT_SID") && Deno.env.get("TWILIO_AUTH_TOKEN"));
export {
  LINK_TTL_MS,
  deweyEnabled,
  deweyNumber,
  isPhoneOnly,
  isUsNumber,
  newLinkCode,
  readLinkCode
};
