import { createHmac, timingSafeEqual } from "node:crypto";
import { FOOTER_MARKER, footerLinksHtml, legacyFooterHtml } from "./emailLayout.js";
const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";
const sign = (email) => createHmac("sha256", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").update(`unsubscribe:${email}`).digest("base64url");
function encodeEmailToken(email) {
  try {
    const address = (email || "").toLowerCase().trim();
    return encodeURIComponent(`${btoa(address)}.${sign(address)}`);
  } catch {
    return "";
  }
}
function decodeEmailToken(token) {
  try {
    const [address, signature = ""] = decodeURIComponent(token || "").split(".");
    const email = atob(address).toLowerCase().trim();
    const [a, b] = [Buffer.from(signature), Buffer.from(sign(email))];
    return { email, signed: a.length === b.length && timingSafeEqual(a, b) };
  } catch {
    return { email: "", signed: false };
  }
}
async function shouldSkipEmail(api, email, category = "marketing") {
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
function appendUnsubscribeLink(html, email, label = "Unsubscribe") {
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
export {
  appendUnsubscribeLink,
  decodeEmailToken,
  encodeEmailToken,
  shouldSkipEmail
};
