// Generated from functions/sendTemplatedEmail.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { appendUnsubscribeLink } from "../shared/emailUnsubscribe.js";
import { renderEmail } from "../shared/emailLayout.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to,
      subject,
      html
    })
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}
function applyVars(str, vars) {
  return str.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`);
}
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { template_key, to, vars = {} } = await req.json();
    if (!template_key || !to) {
      return Response.json({ error: "template_key and to are required" }, { status: 400 });
    }
    const templates = await api.asServiceRole.entities.EmailTemplate.filter({ key: template_key });
    const tpl = templates[0];
    if (!tpl) {
      return Response.json({ error: `Template "${template_key}" not found. Save it from the Admin > Communications tab first.` }, { status: 404 });
    }
    const subject = applyVars(tpl.subject, vars);
    let body = applyVars(tpl.html_body, vars);
    if (!/<html[\s>]|<body[\s>]/i.test(body)) {
      body = renderEmail({ heading: "", preheader: "", bodyHtml: body });
    }
    await sendEmail({ to, subject, html: body });
    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
