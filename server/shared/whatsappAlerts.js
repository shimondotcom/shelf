import { sendMessage, twilioContent, twilioConfigured } from "../agent/channels/twilio.js";
import { deweyEnabled, deweyNumber, isPhoneOnly, isUsNumber } from "./whatsapp.js";
import { userLang } from "./emailLanguage.js";
import { isRtl, translator } from "./emailText.js";
import { link } from "./emailLayout.js";
import { TEMPLATES, LANGS, templateName, templateContent, chatBody, chatName } from "./whatsappTemplates.js";
const hasInbox = (email) => !!email && !isPhoneOnly(email);
const CHANNELS = ["both", "whatsapp", "email"];
const alertChannel = (user) => !hasInbox(user?.email) ? "whatsapp" : CHANNELS.includes(user.alert_channel) ? user.alert_channel : "both";
async function findUser(api, email) {
  const address = String(email || "").trim().toLowerCase();
  return address ? (await api.asServiceRole.entities.User.filter({ email: address }, null, 1))[0] || null : null;
}
async function alsoEmail(api, email, alerted) {
  if (!hasInbox(email)) return false;
  return !alerted || alertChannel(await findUser(api, email)) !== "whatsapp";
}
async function connectButton(api, email, t, next) {
  try {
    if (!deweyEnabled() || !hasInbox(email)) return null;
    const user = await findUser(api, email);
    if (!user || (await api.asServiceRole.entities.WhatsappLink.filter({ user_id: user.id }, null, 1)).length) return null;
    return { label: t("Get this on WhatsApp"), url: `${Deno.env.get("APP_URL") || "https://shelf.is"}/connect-whatsapp?again=1&open=1&next=${encodeURIComponent(next)}` };
  } catch (e) {
    console.error("connectButton", e?.message);
    return null;
  }
}
const channelNote = (t, alerted) => alerted ? `${t("You also get this on WhatsApp.")} ${link(t("Choose where you get it"), `${Deno.env.get("APP_URL") || "https://shelf.is"}/profile#alerts`)}` : "";
function cleanVar(value, lang = "en", most = 200) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  const short = text.length > most ? `${text.slice(0, most - 1)}\u2026` : text || "-";
  return isRtl(lang) && !/^https?:/.test(short) ? `\u2068${short}\u2069` : short;
}
const alertDate = (date, lang) => translator(lang).formatDate(date, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
let known = null;
let knownAt = 0;
async function findTemplate(name) {
  if (!known || !known[name]?.approved && Date.now() - knownAt > 10 * 60 * 1e3) {
    const { contents = [] } = await twilioContent("GET", "/ContentAndApprovals?PageSize=500");
    known = Object.fromEntries(contents.map((c) => [c.friendly_name, { sid: c.sid, approved: c.approval_requests?.status === "approved", marketing: /marketing/i.test(c.approval_requests?.category || "") }]));
    knownAt = Date.now();
  }
  return known[name] || null;
}
const inSession = (contact) => !contact.last_inbound_at || Date.now() - new Date(contact.last_inbound_at).getTime() < 24 * 60 * 60 * 1e3;
function onCurrentNumber(contact) {
  const sender = `whatsapp:+${deweyNumber()}`;
  return contact.sender === sender ? contact : { ...contact, sender, last_inbound_at: (/* @__PURE__ */ new Date(0)).toISOString() };
}
async function alertContact(api, email, { asked = false } = {}) {
  const { WhatsappLink, WhatsappContact } = api.asServiceRole.entities;
  const user = await findUser(api, email);
  if (!user || user.disabled || !asked && alertChannel(user) === "email") return null;
  const [link2] = await WhatsappLink.filter({ user_id: user.id }, null, 1);
  if (!link2) return null;
  const [contact] = await WhatsappContact.filter({ address: `whatsapp:${link2.phone}` }, null, 1);
  if (!contact || contact.stopped_at) return null;
  return { ...onCurrentNumber(contact), channel: alertChannel(user), lang: user.locale ? userLang(user) : contact.lang || "en" };
}
const templateLang = (kind, lang) => TEMPLATES[kind][lang] ? lang : "en";
async function madeOnce(name, content) {
  const found = await findTemplate(name);
  if (found?.sid) return found.sid;
  const { sid } = await twilioContent("POST", "/Content", content);
  if (known && sid) known[name] = { sid, approved: false };
  return sid;
}
const variables = (kind, list, lang) => Object.fromEntries(list.map((v, i) => {
  const inButton = TEMPLATES[kind].buttons?.some(([id]) => id.includes(`{{${i + 1}}}`));
  return [String(i + 1), inButton ? String(v) : cleanVar(v, lang, TEMPLATES[kind].long?.includes(i + 1) ? 600 : 200)];
}));
async function chatMessage(kind, list, lang) {
  const vars = variables(kind, list, lang);
  if (!TEMPLATES[kind].buttons) return { body: chatBody(kind, lang).replace(/\{\{(\d+)\}\}/g, (_, n) => vars[n]) };
  try {
    const contentSid = await madeOnce(chatName(kind, lang), templateContent(kind, lang, { chat: true }));
    return contentSid ? { contentSid, contentVariables: vars } : null;
  } catch (e) {
    console.error("WhatsApp chat message", kind, e?.message);
    return null;
  }
}
async function sendTemplate(contact, kind, values) {
  const lang = templateLang(kind, contact.lang);
  const list = typeof values === "function" ? values(lang) : values;
  const to = { to: contact.address, from: contact.sender };
  if (!TEMPLATES[kind].sessionOnly && contact.last_inbound_at && inSession(contact)) {
    const message = await chatMessage(kind, list, lang);
    if (message) return sendMessage({ ...to, ...message });
  }
  const name = templateName(kind, lang);
  const found = await findTemplate(name);
  const sid = TEMPLATES[kind].sessionOnly ? await madeOnce(name, templateContent(kind, lang)) : found?.sid;
  if (!sid) throw new Error(`template ${name} isn't set up in Twilio`);
  if (!found?.approved && !inSession(contact)) throw new Error(`template ${name} isn't approved yet`);
  if (found?.approved && found.marketing && isUsNumber(contact.address)) throw new Error(`template ${name} is marketing, not delivered to US numbers`);
  return sendMessage({ ...to, contentSid: sid, contentVariables: variables(kind, list, lang) });
}
async function sendAlert(api, email, kind, values, { key, recentText = null, recent = null, photo = null, asked = false }) {
  if (!twilioConfigured()) return false;
  const { WhatsappAlert } = api.asServiceRole.entities;
  let claimed = false;
  try {
    const contact = await alertContact(api, email, { asked });
    if (!contact) return false;
    try {
      await WhatsappAlert.create({ id: key, user_email: contact.user_email, kind });
    } catch (e) {
      if (/duplicate key/i.test(e.message)) return "already";
      throw e;
    }
    claimed = true;
    const wroteToday = contact.last_inbound_at && inSession(contact);
    const body = wroteToday ? recentText?.(contact.lang) : null;
    const usual = () => sendTemplate(contact, kind, values);
    const msg = body ? await sendMessage({ to: contact.address, from: contact.sender, body, mediaUrl: photo?.url }) : wroteToday && recent ? await sendTemplate(contact, recent.kind, recent.values).catch((e) => (console.error("WhatsApp recent message", recent.kind, e?.message), usual())) : await usual();
    if (photo && wroteToday && !body) {
      await sendMessage({ to: contact.address, from: contact.sender, body: photo.text?.(contact.lang), mediaUrl: photo.url }).catch((e) => console.error("WhatsApp photo", e?.message));
    }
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
    if (TEMPLATES[kind].later) continue;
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
  if (submit) known = null;
  return out;
}
export {
  CHANNELS,
  alertChannel,
  alertContact,
  alertDate,
  alsoEmail,
  channelNote,
  cleanVar,
  connectButton,
  hasInbox,
  sendAlert,
  sendTemplate,
  syncTemplates
};
