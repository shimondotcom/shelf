import { sendMessage, twilioContent, twilioConfigured } from "../agent/channels/twilio.js";
import { isPhoneOnly } from "./whatsapp.js";
import { userLang } from "./emailLanguage.js";
import { isRtl, translator } from "./emailText.js";
import { TEMPLATES, LANGS, templateName, templateContent } from "./whatsappTemplates.js";
const hasInbox = (email) => !!email && !isPhoneOnly(email);
function cleanVar(value, lang = "en") {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  const short = text.length > 200 ? `${text.slice(0, 199)}\u2026` : text || "-";
  return isRtl(lang) && !/^https?:/.test(short) ? `\u2068${short}\u2069` : short;
}
const alertDate = (date, lang) => translator(lang).formatDate(date, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
let sids = null;
let sidsAt = 0;
async function contentSid(name) {
  if (!sids || !sids[name] && Date.now() - sidsAt > 10 * 60 * 1e3) {
    const { contents = [] } = await twilioContent("GET", "/Content?PageSize=500");
    sids = Object.fromEntries(contents.map((c) => [c.friendly_name, c.sid]));
    sidsAt = Date.now();
  }
  return sids[name] || null;
}
async function alertContact(api, email) {
  const address = String(email || "").trim().toLowerCase();
  if (!address) return null;
  const { User, WhatsappLink, WhatsappContact } = api.asServiceRole.entities;
  const [user] = await User.filter({ email: address }, null, 1);
  if (!user || user.disabled) return null;
  const [link] = await WhatsappLink.filter({ user_id: user.id }, null, 1);
  if (!link) return null;
  const [contact] = await WhatsappContact.filter({ address: `whatsapp:${link.phone}` }, null, 1);
  if (!contact || contact.stopped_at) return null;
  return { ...contact, lang: user.locale ? userLang(user) : contact.lang || "en" };
}
const templateLang = (kind, lang) => TEMPLATES[kind][lang] ? lang : "en";
async function sendTemplate(contact, kind, values) {
  const lang = templateLang(kind, contact.lang);
  const list = typeof values === "function" ? values(lang) : values;
  let sid = await contentSid(templateName(kind, lang));
  if (!sid && TEMPLATES[kind].sessionOnly) {
    sid = (await twilioContent("POST", "/Content", templateContent(kind, lang))).sid;
    if (sids && sid) sids[templateName(kind, lang)] = sid;
  }
  if (!sid) throw new Error(`template ${templateName(kind, lang)} isn't set up in Twilio`);
  const vars = Object.fromEntries(list.map((v, i) => {
    const inButton = TEMPLATES[kind].buttons?.some(([id]) => id.includes(`{{${i + 1}}}`));
    return [String(i + 1), inButton ? String(v) : cleanVar(v, lang)];
  }));
  return sendMessage({ to: contact.address, from: contact.sender, contentSid: sid, contentVariables: vars });
}
async function sendAlert(api, email, kind, values, { key, text = null }) {
  if (!twilioConfigured()) return false;
  const { WhatsappAlert } = api.asServiceRole.entities;
  let claimed = false;
  try {
    const contact = await alertContact(api, email);
    if (!contact) return false;
    try {
      await WhatsappAlert.create({ id: key, user_email: contact.user_email, kind });
    } catch (e) {
      if (/duplicate key/i.test(e.message)) return false;
      throw e;
    }
    claimed = true;
    const msg = text ? await sendMessage({ to: contact.address, from: contact.sender, body: text(contact.lang) }) : await sendTemplate(contact, kind, values);
    await WhatsappAlert.update(key, { message_sid: msg.sid }).catch(() => {
    });
    return true;
  } catch (e) {
    console.error("WhatsApp alert failed", kind, e?.message);
    if (claimed) await WhatsappAlert.delete(key).catch(() => {
    });
    return false;
  }
}
async function syncTemplates({ submit = false } = {}) {
  const { contents = [] } = await twilioContent("GET", "/ContentAndApprovals?PageSize=500");
  const existing = Object.fromEntries(contents.map((c) => [c.friendly_name, c]));
  const out = [];
  for (const kind of Object.keys(TEMPLATES)) {
    for (const lang of LANGS) {
      const name = templateName(kind, lang);
      const approval = existing[name]?.approval_requests;
      const row = { name, sid: existing[name]?.sid || null, status: approval?.status || (existing[name] ? "unsubmitted" : "missing"), rejection_reason: approval?.rejection_reason || "", category: approval?.category || "" };
      try {
        if (submit && !row.sid) {
          row.sid = (await twilioContent("POST", "/Content", templateContent(kind, lang))).sid;
          row.status = "unsubmitted";
        }
        if (TEMPLATES[kind].sessionOnly) {
          if (row.sid) row.status = "no approval needed";
        } else if (submit && row.sid && row.status === "unsubmitted") {
          const r = await twilioContent("POST", `/Content/${row.sid}/ApprovalRequests/whatsapp`, { name, category: "UTILITY" });
          row.status = r.status || "received";
          row.category = r.category || "UTILITY";
        }
      } catch (e) {
        row.error = e.message;
      }
      out.push(row);
    }
  }
  if (submit) sids = null;
  return out;
}
export {
  alertContact,
  alertDate,
  cleanVar,
  hasInbox,
  sendAlert,
  sendTemplate,
  syncTemplates
};
