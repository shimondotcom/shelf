import { FOOTER_MARKER, footerLinksHtml, legacyFooterHtml } from "./emailLayout.js";
const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";
function encodeEmailToken(email) {
  try {
    return encodeURIComponent(btoa(email || ""));
  } catch {
    return "";
  }
}
function decodeEmailToken(token) {
  try {
    return atob(decodeURIComponent(token || ""));
  } catch {
    return "";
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
