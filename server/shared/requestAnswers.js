import { link, paragraph } from "./emailLayout.js";
import { EMAIL_LANGS, translator } from "./emailText.js";
import { publicName } from "./groups.js";
import { deweyEnabled } from "./whatsapp.js";
const DEWEY_NUMBER = () => (Deno.env.get("DEWEY_WHATSAPP_NUMBER") || "16206478408").replace(/\D/g, "");
const plain = (text) => String(text || "").replace(/[\u2060-\u2069\u200e\u200f]/g, "");
const words = (t, name) => ({ approve: plain(t("Tell {name} yes", { name })), decline: plain(t("Tell {name} no", { name })) });
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERNS = EMAIL_LANGS.flatMap((lang) => Object.entries(words(translator(lang).t, "@")).map(([kind, text]) => ({ lang, kind, re: new RegExp(`^${escaped(text).replace("@", "[-\u05BE]?(.{1,60}?)")}[.!\u3002]*$`, "iu") })));
function readAnswer(text) {
  const said = plain(text).trim();
  for (const { lang, kind, re } of PATTERNS) {
    const person = said.match(re)?.[1].trim();
    if (person) return { kind, person, lang };
  }
  return null;
}
async function textDewey(api, email, t, name) {
  try {
    const first = publicName(name, "").split(/\s+/)[0];
    if (!first || !deweyEnabled()) return "";
    const { User, WhatsappLink } = api.asServiceRole.entities;
    const [user] = await User.filter({ email: String(email || "").trim().toLowerCase() }, null, 1);
    if (!user || !(await WhatsappLink.filter({ user_id: user.id }, null, 1)).length) return "";
    const say = words(t, first);
    const chat = (text) => link(text, `https://wa.me/${DEWEY_NUMBER()}?text=${encodeURIComponent(text)}`);
    return paragraph(t('Or text Dewey on WhatsApp: "{yes}" or "{no}".', { yes: chat(say.approve), no: chat(say.decline) }));
  } catch (e) {
    console.error("textDewey", e?.message);
    return "";
  }
}
export {
  readAnswer,
  textDewey
};
