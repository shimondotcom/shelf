// Shared helpers for email unsubscribe / preference handling.
// Used by every Resend-SendEmail backend function so a single footer link and
// a single opt-out check cover the whole email program.

const APP_URL = () => Deno.env.get("BASE44_APP_URL") || "https://shelf.base44.app";

// Encode / decode an email as a tamper-light token (base64 of the email). This
// is NOT a security boundary — email unsubscribe links are inherently tied to
// the recipient's inbox — it keeps the URL readable and avoids leaking the
// raw email into web logs.
export function encodeEmailToken(email) {
  try {
    return encodeURIComponent(btoa(email || ""));
  } catch {
    return "";
  }
}

export function decodeEmailToken(token) {
  try {
    return atob(decodeURIComponent(token || ""));
  } catch {
    return "";
  }
}

// Returns true if the recipient has opted out of the given category of email.
//   category="marketing"     → blocked when marketing_unsubscribed OR all_unsubscribed
//   category="transactional"  → blocked only when all_unsubscribed
// Lookup failures default to "do not block" so a transient DB error never
// accidentally swallows an active-loan reminder.
export async function shouldSkipEmail(base44, email, category = "marketing") {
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

// The single unsubscribe footer injected into the bottom of every email body.
// Safe to call on html that already ends in </body> or on plain html strings.
export function appendUnsubscribeLink(html, email, label = "Unsubscribe") {
  if (!email) return html;
  const token = encodeEmailToken(email);
  const url = `${APP_URL()}/unsubscribe/${token}`;
  const footer = `
    <div style="text-align:center;padding:18px 24px 20px;margin-top:8px;border-top:1px solid #f0ebe4;background:#faf8f5;color:#9a8f80;font-size:11px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
      <p style="margin:0;">You received this email from <a href="${APP_URL()}" style="color:#8B4513;text-decoration:none;">Shelf</a>.</p>
      <p style="margin:6px 0 0;"><a href="${url}" style="color:#8B4513;text-decoration:none;font-weight:600;">${label}</a> &nbsp;·&nbsp; <a href="${APP_URL()}/dashboard" style="color:#8B4513;text-decoration:none;">Email settings</a></p>
    </div>`;
  if (html && html.includes("</body>")) {
    return html.replace("</body>", footer + "</body>");
  }
  return (html || "") + footer;
}