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
const deweyEnabled = () => !!(Deno.env.get("TWILIO_ACCOUNT_SID") && Deno.env.get("TWILIO_AUTH_TOKEN"));
export {
  LINK_TTL_MS,
  deweyEnabled,
  deweyNumber,
  isPhoneOnly,
  newLinkCode,
  readLinkCode
};
