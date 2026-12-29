// Dewey's WhatsApp alerts, sent next to the emails for the same event.
//
//   await sendAlert(api, email, "due_soon", [title, lender, date], { key: `due_soon:${book.id}:${book.due_date}` });
//
// Only people who have written to Dewey get alerts, until they text STOP or ask for email
// only. An email for the same event goes out when alsoEmail() says so. An alert
// never throws: a WhatsApp problem must not break a loan or the email that goes with it.
import { sendMessage, twilioContent, twilioConfigured } from "../../server/agent/channels/twilio.js";
import { deweyEnabled, deweyNumber, isPhoneOnly, isUsNumber } from "./whatsapp.ts";
import { userLang } from "./emailLanguage.ts";
import { isRtl, translator } from "./emailText.ts";
import { link } from "./emailLayout.ts";
import { TEMPLATES, LANGS, templateName, templateContent, chatBody, chatName } from "./whatsappTemplates.ts";

// People who joined over WhatsApp have a placeholder address that gets no mail.
export const hasInbox = (email) => !!email && !isPhoneOnly(email);

// Where someone wants borrow requests and due dates (users.alert_channel, set in the
// profile or by telling Dewey). Everyone starts with both.
export const CHANNELS = ["both", "whatsapp", "email"];
export const alertChannel = (user) => (!hasInbox(user?.email) ? "whatsapp" : CHANNELS.includes(user.alert_channel) ? user.alert_channel : "both");

async function findUser(api, email) {
  const address = String(email || "").trim().toLowerCase();
  return address ? (await api.asServiceRole.entities.User.filter({ email: address }, null, 1))[0] || null : null;
}

// Whether to email someone about something too. `alerted` is what sendAlert returned: people
// who want WhatsApp only still get the email when the alert didn't go out.
export async function alsoEmail(api, email, alerted) {
  if (!hasInbox(email)) return false;
  return !alerted || alertChannel(await findUser(api, email)) !== "whatsapp";
}

// A "Get this on WhatsApp" button for the email of someone whose account has no WhatsApp yet.
// A number they only typed in the profile isn't messaged: they connect it themselves. The
// button opens the page that makes a short-lived code, because a code in a forwarded email
// would let someone else connect their phone. `next` is where they go afterwards.
export async function connectButton(api, email, t, next) {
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

// The line at the bottom of an email whose alert went out on WhatsApp as well.
export const channelNote = (t, alerted) =>
  alerted ? `${t("You also get this on WhatsApp.")} ${link(t("Choose where you get it"), `${Deno.env.get("APP_URL") || "https://shelf.is"}/profile#alerts`)}` : "";

// WhatsApp rejects variables that are empty or contain line breaks or runs of spaces.
export function cleanVar(value, lang = "en", most = 200) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  const short = text.length > most ? `${text.slice(0, most - 1)}…` : text || "-";
  // Keep an English title from scrambling the right-to-left sentence around it.
  return isRtl(lang) && !/^https?:/.test(short) ? `\u2068${short}\u2069` : short;
}

export const alertDate = (date, lang) => translator(lang).formatDate(date, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

// Template name -> { sid, approved, marketing }, as Twilio has them.
let known = null;
let knownAt = 0;
async function findTemplate(name) {
  if (!known || (!known[name]?.approved && Date.now() - knownAt > 10 * 60 * 1000)) {
    const { contents = [] } = await twilioContent("GET", "/ContentAndApprovals?PageSize=500");
    known = Object.fromEntries(contents.map((c) => [c.friendly_name, { sid: c.sid, approved: c.approval_requests?.status === "approved", marketing: /marketing/i.test(c.approval_requests?.category || "") }]));
    knownAt = Date.now();
  }
  return known[name] || null;
}

// WhatsApp delivers anything for 24 hours after someone's last message, and after that only
// approved templates. Twilio accepts the rest and drops it later, so check before sending.
const inSession = (contact) => !contact.last_inbound_at || Date.now() - new Date(contact.last_inbound_at).getTime() < 24 * 60 * 60 * 1000;

// Someone who last wrote to a number Dewey had before is written to from the one he has now.
// WhatsApp's 24 hours count per number, so there they haven't written yet.
function onCurrentNumber(contact) {
  const sender = `whatsapp:+${deweyNumber()}`;
  return contact.sender === sender ? contact : { ...contact, sender, last_inbound_at: new Date(0).toISOString() };
}

// The number to alert this person on, or null. It has to be connected to their account
// (whatsapp_links, proven by a message from that phone; the number on their profile can
// be anyone's), and they haven't turned alerts off or asked for email only.
// `asked`: something they set up with Dewey here, so the choice of channel doesn't matter.
export async function alertContact(api, email, { asked = false } = {}) {
  const { WhatsappLink, WhatsappContact } = api.asServiceRole.entities;
  const user = await findUser(api, email);
  if (!user || user.disabled || (!asked && alertChannel(user) === "email")) return null;
  const [link] = await WhatsappLink.filter({ user_id: user.id }, null, 1);
  if (!link) return null;
  const [contact] = await WhatsappContact.filter({ address: `whatsapp:${link.phone}` }, null, 1);
  if (!contact || contact.stopped_at) return null;
  return { ...onCurrentNumber(contact), channel: alertChannel(user), lang: user.locale ? userLang(user) : contact.lang || "en" };
}

// Meta approves templates one language at a time, so people whose language has none yet
// get the English one.
const templateLang = (kind, lang) => (TEMPLATES[kind][lang] ? lang : "en");

// Messages that need no approval are made in Twilio the first time.
async function madeOnce(name, content) {
  const found = await findTemplate(name);
  if (found?.sid) return found.sid;
  const { sid } = await twilioContent("POST", "/Content", content);
  if (known && sid) known[name] = { sid, approved: false };
  return sid;
}

// The values as Twilio takes them: { "1": "Noa Levi", ... }
const variables = (kind, list, lang) => Object.fromEntries(list.map((v, i) => {
  const inButton = TEMPLATES[kind].buttons?.some(([id]) => id.includes(`{{${i + 1}}}`)); // ids stay exactly as they are
  return [String(i + 1), inButton ? String(v) : cleanVar(v, lang, TEMPLATES[kind].long?.includes(i + 1) ? 600 : 200)];
}));

// The alert without "Hi, it's Dewey from Shelf", for someone who wrote in the last 24 hours.
// Returns what to send, or null when it can't be made, and then the template goes out.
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

// values: an array, or (lang) => array when they include a date.
export async function sendTemplate(contact, kind, values) {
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
  // WhatsApp doesn't deliver marketing templates to US numbers, and Twilio says so only later.
  // Meta decides what counts as marketing. Failing here lets the email go out instead.
  if (found?.approved && found.marketing && isUsNumber(contact.address)) throw new Error(`template ${name} is marketing, not delivered to US numbers`);
  return sendMessage({ ...to, contentSid: sid, contentVariables: variables(kind, list, lang) });
}

// values: as in sendTemplate.
// key: names this alert, so a second run or a second caller doesn't repeat it.
// recentText: (lang) => string, plain words used instead of the template for people who wrote in
// the last 24 hours; WhatsApp drops it otherwise. It may return nothing for a language, and then
// the template goes out.
// recent: { kind, values }, a session-only template with buttons used instead for those people.
// photo: { url, text }, a picture for people who wrote in the last 24 hours; later WhatsApp drops
// it. It goes with recentText, or else in a message of its own after the one with the buttons.
// Returns true when sent, "already" when an earlier run sent it, and false when it wasn't.
export async function sendAlert(api, email, kind, values, { key, recentText = null, recent = null, photo = null, asked = false }) {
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
    const msg = body
      ? await sendMessage({ to: contact.address, from: contact.sender, body, mediaUrl: photo?.url })
      : wroteToday && recent
        ? await sendTemplate(contact, recent.kind, recent.values).catch((e) => (console.error("WhatsApp recent message", recent.kind, e?.message), usual()))
        : await usual();
    if (photo && wroteToday && !body) {
      await sendMessage({ to: contact.address, from: contact.sender, body: photo.text?.(contact.lang), mediaUrl: photo.url }).catch((e) => console.error("WhatsApp photo", e?.message));
    }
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
