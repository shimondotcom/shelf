// Dewey's WhatsApp alerts, sent next to the emails for the same event.
//
//   await sendAlert(api, email, "due_soon", [title, lender, date], { key: `due_soon:${book.id}:${book.due_date}` });
//
// Only people who have written to Dewey get alerts, until they text STOP. An alert
// never throws: a WhatsApp problem must not break a loan or the email that goes with it.
import { sendMessage, twilioContent, twilioConfigured } from "../../server/agent/channels/twilio.js";
import { isPhoneOnly } from "./whatsapp.ts";
import { userLang } from "./emailLanguage.ts";
import { isRtl, translator } from "./emailText.ts";
import { TEMPLATES, LANGS, templateName, templateContent } from "./whatsappTemplates.ts";

// People who joined over WhatsApp have a placeholder address that gets no mail.
export const hasInbox = (email) => !!email && !isPhoneOnly(email);

// WhatsApp rejects variables that are empty or contain line breaks or runs of spaces.
export function cleanVar(value, lang = "en") {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  const short = text.length > 200 ? `${text.slice(0, 199)}…` : text || "-";
  // Keep an English title from scrambling the right-to-left sentence around it.
  return isRtl(lang) && !/^https?:/.test(short) ? `\u2068${short}\u2069` : short;
}

export const alertDate = (date, lang) => translator(lang).formatDate(date, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

// Template name -> Twilio content SID, as Twilio has them.
let sids = null;
let sidsAt = 0;
async function contentSid(name) {
  if (!sids || (!sids[name] && Date.now() - sidsAt > 10 * 60 * 1000)) {
    const { contents = [] } = await twilioContent("GET", "/Content?PageSize=500");
    sids = Object.fromEntries(contents.map((c) => [c.friendly_name, c.sid]));
    sidsAt = Date.now();
  }
  return sids[name] || null;
}

// The number to alert this person on, or null. It has to be connected to their account
// (whatsapp_links, proven by a message from that phone; the number on their profile can
// be anyone's), and they haven't turned alerts off.
export async function alertContact(api, email) {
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

// Meta approves templates one language at a time, so people whose language has none yet
// get the English one.
const templateLang = (kind, lang) => (TEMPLATES[kind][lang] ? lang : "en");

// values: an array, or (lang) => array when they include a date.
export async function sendTemplate(contact, kind, values) {
  const lang = templateLang(kind, contact.lang);
  const list = typeof values === "function" ? values(lang) : values;
  let sid = await contentSid(templateName(kind, lang));
  // Session-only templates need no approval from Meta, so make them the first time.
  if (!sid && TEMPLATES[kind].sessionOnly) {
    sid = (await twilioContent("POST", "/Content", templateContent(kind, lang))).sid;
    if (sids && sid) sids[templateName(kind, lang)] = sid;
  }
  if (!sid) throw new Error(`template ${templateName(kind, lang)} isn't set up in Twilio`);
  const vars = Object.fromEntries(list.map((v, i) => {
    const inButton = TEMPLATES[kind].buttons?.some(([id]) => id.includes(`{{${i + 1}}}`)); // ids stay exactly as they are
    return [String(i + 1), inButton ? String(v) : cleanVar(v, lang)];
  }));
  return sendMessage({ to: contact.address, from: contact.sender, contentSid: sid, contentVariables: vars });
}

// values: as in sendTemplate.
// key: names this alert, so a second run or a second caller doesn't repeat it.
// text: (lang) => string sends plain words instead of a template. Only for people who
// wrote in the last 24 hours; WhatsApp drops it otherwise.
export async function sendAlert(api, email, kind, values, { key, text = null }) {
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
    const msg = text
      ? await sendMessage({ to: contact.address, from: contact.sender, body: text(contact.lang) })
      : await sendTemplate(contact, kind, values);
    await WhatsappAlert.update(key, { message_sid: msg.sid }).catch(() => {});
    return true;
  } catch (e) {
    console.error("WhatsApp alert failed", kind, e?.message);
    // Not sent, so let a later run try again.
    if (claimed) await WhatsappAlert.delete(key).catch(() => {});
    return false;
  }
}

// Creates the templates Twilio doesn't have yet and submits them to Meta. Safe to
// repeat. With submit = false it only reports where each one stands.
export async function syncTemplates({ submit = false } = {}) {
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
