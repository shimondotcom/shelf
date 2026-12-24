// Shared helpers for email unsubscribe / preference handling.
// Used by every Resend-SendEmail backend function so a single footer link and
// a single opt-out check cover the whole email program.
import { createHmac, timingSafeEqual } from "node:crypto";
import { FOOTER_MARKER, footerLinksHtml, legacyFooterHtml } from "./emailLayout.ts";

const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";

// The link in an email's footer: the address in base64, then a signature, so only someone
// who got the email can change that address's settings.
const sign = (email) => createHmac("sha256", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "")
  .update(`unsubscribe:${email}`).digest("base64url");

export function encodeEmailToken(email) {
  try {
    const address = (email || "").toLowerCase().trim();
    return encodeURIComponent(`${btoa(address)}.${sign(address)}`);
  } catch {
    return "";
  }
}

// -> { email, signed }. Emails sent before December 25, 2026 have no signature.
export function decodeEmailToken(token) {
  try {
    const [address, signature = ""] = decodeURIComponent(token || "").split(".");
    const email = atob(address).toLowerCase().trim();
    const [a, b] = [Buffer.from(signature), Buffer.from(sign(email))];
    return { email, signed: a.length === b.length && timingSafeEqual(a, b) };
  } catch {
    return { email: "", signed: false };
  }
}

// Returns true if the recipient has opted out of the given category of email.
//   category="marketing"     → blocked when marketing_unsubscribed OR all_unsubscribed
//   category="transactional"  → blocked only when all_unsubscribed
// Lookup failures default to "do not block" so a transient DB error never
// accidentally swallows an active-loan reminder.
export async function shouldSkipEmail(api, email, category = "marketing") {
  if (!email) return false;
  try {
    const prefs = await api.asServiceRole.entities.EmailPreference.filter({ email: email.toLowerCase() });
    const p = prefs && prefs[0];
    if (!p) return false;
    if (p.all_unsubscribed) return true;
    if (category === "marketing" && p.marketing_unsubscribed) return true;
    return false;
  } catch {
    return false;
  }
}

// The single unsubscribe footer injected into every email.
// Emails built with renderEmail() (emailLayout.ts) carry a footer marker, which
// is replaced in place so the links sit inside the branded footer. Any other
// html gets a standalone footer appended (before </body> when present).
export function appendUnsubscribeLink(html, email, label = "Unsubscribe") {
  if (!email) return html;
  const token = encodeEmailToken(email);
  const unsubscribeUrl = `${APP_URL()}/unsubscribe/${token}`;
  const settingsUrl = `${APP_URL()}/profile`;
  if (html && html.includes(FOOTER_MARKER)) {
    return html.replace(FOOTER_MARKER, footerLinksHtml({ unsubscribeUrl, settingsUrl, label, lang: html.match(/<html lang="(\w+)"/)?.[1] || "en" }));
  }
  const footer = legacyFooterHtml({ appUrl: APP_URL(), unsubscribeUrl, settingsUrl, label });
  if (html && html.includes("</body>")) {
    return html.replace("</body>", footer + "</body>");
  }
  return (html || "") + footer;
}
