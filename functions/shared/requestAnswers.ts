// Answering a request by texting Dewey. The emails about a request suggest "Tell Dana yes" and
// "Tell Dana no", as links that open the chat with those words typed in, and readAnswer
// recognises exactly them in every language, so they never depend on the model.
import { link, paragraph } from "./emailLayout.ts";
import { EMAIL_LANGS, translator } from "./emailText.ts";
import { publicName } from "./groups.ts";
import { deweyEnabled } from "./whatsapp.ts";

const DEWEY_NUMBER = () => (Deno.env.get("DEWEY_WHATSAPP_NUMBER") || "16206478408").replace(/\D/g, "");
const plain = (text) => String(text || "").replace(/[\u2060-\u2069\u200e\u200f]/g, ""); // marks for right-to-left text

const words = (t, name) => ({ approve: plain(t("Tell {name} yes", { name })), decline: plain(t("Tell {name} no", { name })) });

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERNS = EMAIL_LANGS.flatMap((lang) => Object.entries(words(translator(lang).t, "@")).map(([kind, text]) =>
  ({ lang, kind, re: new RegExp(`^${escaped(text).replace("@", "[-־]?(.{1,60}?)")}[.!。]*$`, "iu") })));

// "Tell Dana yes" -> { kind: "approve" | "decline", person, lang }, or null.
export function readAnswer(text) {
  const said = plain(text).trim();
  for (const { lang, kind, re } of PATTERNS) {
    const person = said.match(re)?.[1].trim();
    if (person) return { kind, person, lang };
  }
  return null;
}

// The line in an email about a request from `name`, for someone whose WhatsApp is connected,
// wherever they get their alerts. Others have connectButton.
export async function textDewey(api, email, t, name) {
  try {
    const first = publicName(name, "").split(/\s+/)[0];
    if (!first || !deweyEnabled()) return "";
    const { User, WhatsappLink } = api.asServiceRole.entities;
    const [user] = await User.filter({ email: String(email || "").trim().toLowerCase() }, null, 1);
    if (!user || !(await WhatsappLink.filter({ user_id: user.id }, null, 1)).length) return "";
    const say = words(t, first);
    const chat = (text) => link(text, `https://wa.me/${DEWEY_NUMBER()}?text=${encodeURIComponent(text)}`);
    return paragraph(t("Or text Dewey on WhatsApp: \"{yes}\" or \"{no}\".", { yes: chat(say.approve), no: chat(say.decline) }));
  } catch (e) {
    console.error("textDewey", e?.message);
    return "";
  }
}
