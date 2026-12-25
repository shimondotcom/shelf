// The code in the "Sign in to Shelf" message a computer shows as a QR code. It's a hash of
// a secret that stays in this browser (see server/signIn.js, which works it out the same way).
export const REQUEST_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
export const REQUEST_LENGTH = 10;

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));

export async function requestFor(secret) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)));
  return `LOGIN-${Array.from(hash.slice(0, REQUEST_LENGTH), (b) => REQUEST_ALPHABET[b % REQUEST_ALPHABET.length]).join("")}`;
}
