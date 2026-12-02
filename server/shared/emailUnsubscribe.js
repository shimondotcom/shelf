const APP_URL = () => Deno.env.get("BASE44_APP_URL") || "https://shelf.is";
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
async function shouldSkipEmail(base44, email, category = "marketing") {
  if (!email) return false;
  try {
    const prefs = await base44.asServiceRole.entities.EmailPreference.filter({ email: email.toLowerCase() });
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
  const url = `${APP_URL()}/unsubscribe/${token}`;
  const footer = `
    <div style="text-align:center;padding:18px 24px 20px;margin-top:8px;border-top:1px solid #f0ebe4;background:#faf8f5;color:#9a8f80;font-size:11px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
      <p style="margin:0;">You received this email from <a href="${APP_URL()}" style="color:#8B4513;text-decoration:none;">Shelf</a>.</p>
      <p style="margin:6px 0 0;"><a href="${url}" style="color:#8B4513;text-decoration:none;font-weight:600;">${label}</a> &nbsp;\xB7&nbsp; <a href="${APP_URL()}/dashboard" style="color:#8B4513;text-decoration:none;">Email settings</a></p>
    </div>`;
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
