import { apart, farLibraries } from "./area.js";
import { booksAround } from "./nearby.js";
import { goalOf, isClosed, progress } from "./groupGoal.js";
import { tellAdminsJoined } from "./groupJoins.js";
import { adminCount, groupSharedBooks, normEmail, publicName, upsertActiveMember } from "./groups.js";
import { allPartners, shelfName, withPartners } from "./household.js";
import { userLang } from "./emailLanguage.js";
import { invitesLeft, letInByFriend, letInByGroup } from "./inviteOnly.js";
import { sendAlert } from "./whatsappAlerts.js";
import { guessZone, sureZone } from "./nudges.js";
import { deweyNumber } from "./whatsapp.js";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const CODE_LENGTH = 8;
function newCode() {
  const alphabet = LETTERS + DIGITS;
  for (; ; ) {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH * 4));
    const code = [...bytes].filter((b) => b < 256 - 256 % alphabet.length).slice(0, CODE_LENGTH).map((b) => alphabet[b % alphabet.length]).join("");
    if (code.length === CODE_LENGTH && /\d/.test(code)) return code;
  }
}
const JOIN_WORDS = {
  en: "Join",
  he: "\u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA",
  ar: "\u0627\u0646\u0636\u0645\u0627\u0645",
  es: "Unirme",
  fr: "Rejoindre",
  de: "Beitreten",
  hi: "\u091C\u0941\u0921\u093C\u0947\u0902",
  pt: "Entrar",
  zh: "\u52A0\u5165"
};
const JOIN = new RegExp(`^(?:(?:hi|hey|hello|hola|bonjour|hallo|oi|\u05D4\u05D9\u05D9|\u05D4\u05D9|\u05E9\u05DC\u05D5\u05DD|\u0645\u0631\u062D\u0628\u0627|\u0928\u092E\u0938\u094D\u0924\u0947|\u4F60\u597D)?[\\s,!]*(?:dewey|\u05D3\u05D9\u05D5\u05D0\u05D9|\u062F\u064A\u0648\u064A|\u0921\u094D\u092F\u0942\u0908)?[\\s,!]*)?(?:${Object.values(JOIN_WORDS).join("|")})[\\s:]+([a-z0-9]{8})(?![a-z0-9])`.normalize("NFC"), "i");
function readJoinCode(text) {
  const t = String(text || "").normalize("NFC").trim();
  const m = t.match(JOIN) || t.match(/(?:\bcode|einladungscode|קוד(?: ההזמנה)?(?: שלי)?)(?:\s+(?:is|הוא))?[\s:"“״*]+([a-z0-9]{8})(?![a-z0-9])/i) || t.match(/(?<![A-Za-z0-9-])(?=[A-Z0-9]*[A-Z])([A-HJKMNP-Z2-9]{8})(?![A-Za-z0-9-])/);
  return m && /\d/.test(m[1]) ? m[1].toUpperCase() : null;
}
const plain = (s) => String(s || "").replace(/[\u{10000}-\u{10FFFF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
const firstName = (user) => plain(publicName(user.full_name, "")).split(" ")[0];
const INVITED = {
  en: {
    friend: "{name} invited me to Shelf",
    group: "I'd like to join {group} on Shelf",
    plain: "I was invited to Shelf",
    text: "Hi Dewey! {why}. My invite code is {code}"
  },
  he: {
    friend: "\u05E7\u05D9\u05D1\u05DC\u05EA\u05D9 \u05D4\u05D6\u05DE\u05E0\u05D4 \u05DC-Shelf \u05DE{name}",
    group: '\u05D0\u05E9\u05DE\u05D7 \u05DC\u05D4\u05E6\u05D8\u05E8\u05E3 \u05DC"{group}" \u05D1-Shelf',
    plain: "\u05E7\u05D9\u05D1\u05DC\u05EA\u05D9 \u05D4\u05D6\u05DE\u05E0\u05D4 \u05DC-Shelf",
    text: "\u05D4\u05D9\u05D9 \u05D3\u05D9\u05D5\u05D0\u05D9! {why}. \u05E7\u05D5\u05D3 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05DC\u05D9: {code}"
  },
  ar: {
    friend: "\u062F\u0639\u0627\u0646\u064A {name} \u0625\u0644\u0649 Shelf",
    group: "\u0623\u0648\u062F \u0627\u0644\u0627\u0646\u0636\u0645\u0627\u0645 \u0625\u0644\u0649 {group} \u0639\u0644\u0649 Shelf",
    plain: "\u062A\u0644\u0642\u064A\u062A \u062F\u0639\u0648\u0629 \u0625\u0644\u0649 Shelf",
    text: "\u0645\u0631\u062D\u0628\u0627 \u062F\u064A\u0648\u064A! {why}. \u0631\u0645\u0632 \u062F\u0639\u0648\u062A\u064A: {code}"
  },
  es: {
    friend: "{name} me invit\xF3 a Shelf",
    group: "Quiero unirme a {group} en Shelf",
    plain: "Me invitaron a Shelf",
    text: "\xA1Hola, Dewey! {why}. Mi c\xF3digo de invitaci\xF3n es {code}"
  },
  fr: {
    friend: "{name} m'a invit\xE9 sur Shelf",
    group: "Je voudrais rejoindre {group} sur Shelf",
    plain: "J'ai re\xE7u une invitation pour Shelf",
    text: "Bonjour Dewey ! {why}. Mon code d'invitation : {code}"
  },
  de: {
    friend: "{name} hat mich zu Shelf eingeladen",
    group: "Ich m\xF6chte bei {group} auf Shelf mitmachen",
    plain: "Ich habe eine Einladung zu Shelf bekommen",
    text: "Hallo Dewey! {why}. Mein Einladungscode: {code}"
  },
  hi: {
    friend: "{name} \u0928\u0947 \u092E\u0941\u091D\u0947 Shelf \u092A\u0930 \u092C\u0941\u0932\u093E\u092F\u093E \u0939\u0948",
    group: "\u092E\u0948\u0902 Shelf \u092A\u0930 {group} \u0938\u0947 \u091C\u0941\u0921\u093C\u0928\u093E \u091A\u093E\u0939\u0924\u093E/\u091A\u093E\u0939\u0924\u0940 \u0939\u0942\u0901",
    plain: "\u092E\u0941\u091D\u0947 Shelf \u092A\u0930 \u092C\u0941\u0932\u093E\u092F\u093E \u0917\u092F\u093E \u0939\u0948",
    text: "\u0928\u092E\u0938\u094D\u0924\u0947 \u0921\u094D\u092F\u0942\u0908! {why}\u0964 \u092E\u0947\u0930\u093E \u0906\u092E\u0902\u0924\u094D\u0930\u0923 \u0915\u094B\u0921: {code}"
  },
  pt: {
    friend: "{name} me convidou para o Shelf",
    group: "Quero entrar em {group} no Shelf",
    plain: "Recebi um convite para o Shelf",
    text: "Oi Dewey! {why}. Meu c\xF3digo de convite \xE9 {code}"
  },
  zh: {
    friend: "{name} \u9080\u8BF7\u6211\u52A0\u5165 Shelf",
    group: "\u6211\u60F3\u52A0\u5165 Shelf \u4E0A\u7684 {group}",
    plain: "\u6211\u6536\u5230\u4E86 Shelf \u7684\u9080\u8BF7",
    text: "\u4F60\u597D Dewey\uFF01{why}\u3002\u6211\u7684\u9080\u8BF7\u7801\uFF1A{code}"
  }
};
function joinText(code, locale = "en", { from = "", group = "" } = {}) {
  const c = INVITED[locale] || INVITED.en;
  let [name, club] = [plain(from), plain(group)];
  if (locale === "he" && name && !/^[א-ת]/.test(name)) name = `-${name}`;
  const why = club ? c.group.replace("{group}", () => club) : name ? c.friend.replace("{name}", () => name) : c.plain;
  return c.text.replace("{why}", () => why).replace("{code}", code);
}
function inviteLang(text) {
  const t = String(text || "").normalize("NFC").toLowerCase();
  for (const lang of Object.keys(INVITED)) {
    const ending = INVITED[lang].text.split("{why}")[1].replace("{code}", "").replace(/^[.。।\s]+/, "").trim();
    const old = new RegExp(`(?:^|[\\s,!])${JOIN_WORDS[lang]}[\\s:]+[a-z0-9]{8}(?![a-z0-9])`.normalize("NFC"), "i");
    if (t.includes(ending.normalize("NFC").toLowerCase()) || old.test(t)) return lang === "en" ? null : lang;
  }
  return void 0;
}
const joinLink = (code) => `${Deno.env.get("APP_URL") || "https://shelf.is"}/join/${code}`;
async function joinPage(entities, rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return null;
  const { inviter, group } = await findCode(entities, code);
  const [host] = inviter ? [inviter] : group ? await entities.User.filter({ email: group.owner_email }, null, 1) : [];
  const locale = host?.agent_state?.lang || userLang(host);
  const from = inviter && !inviter.disabled ? firstName(inviter) : "";
  const club = group?.join_link_active ? plain(group.name) : "";
  const text = encodeURIComponent(joinText(code, locale, { from, group: club }));
  return { locale, from, group: club, photo: club && group.photo_url || null, chatUrl: `https://wa.me/${deweyNumber()}?text=${text}` };
}
const FRIEND = {
  en: "Let's borrow each other's books on Shelf. Tap this and press send, and we'll see each other's books. No app needed:",
  he: "\u05D1\u05D5\u05D0\u05D5 \u05E0\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DC\u05E9\u05E0\u05D9 \u05D1-Shelf. \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4, \u05D5\u05E0\u05D5\u05DB\u05DC \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D7\u05D3 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05E0\u05D9. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4:",
  ar: "\u0644\u0646\u062A\u0628\u0627\u062F\u0644 \u0627\u0633\u062A\u0639\u0627\u0631\u0629 \u0627\u0644\u0643\u062A\u0628 \u0639\u0644\u0649 Shelf. \u0627\u0636\u063A\u0637 \u0647\u0646\u0627 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629\u060C \u0648\u0633\u064A\u0631\u0649 \u0643\u0644 \u0645\u0646\u0627 \u0643\u062A\u0628 \u0627\u0644\u0622\u062E\u0631. \u0628\u0644\u0627 \u062A\u0637\u0628\u064A\u0642:",
  es: "Prest\xE9monos libros en Shelf. Toca aqu\xED y pulsa enviar, y veremos los libros del otro. Sin instalar nada:",
  fr: "Pr\xEAtons-nous nos livres sur Shelf. Touchez ce lien et appuyez sur envoyer, et chacun verra les livres de l'autre. Sans application :",
  de: "Lass uns auf Shelf gegenseitig B\xFCcher ausleihen. Tipp hier und sende die Nachricht, dann sehen wir die B\xFCcher voneinander. Ganz ohne App:",
  hi: "\u091A\u0932\u093F\u090F Shelf \u092A\u0930 \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u092A\u0922\u093C\u0947\u0902\u0964 \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0915\u0947 \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902, \u092B\u093F\u0930 \u0939\u092E \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0947\u0902\u0917\u0947\u0964 \u0915\u093F\u0938\u0940 \u0910\u092A \u0915\u0940 \u091C\u093C\u0930\u0942\u0930\u0924 \u0928\u0939\u0940\u0902:",
  pt: "Vamos emprestar livros um ao outro no Shelf. Toque aqui e envie a mensagem, e veremos os livros um do outro. Sem precisar de app:",
  zh: "\u6211\u4EEC\u5728 Shelf \u4E0A\u4E92\u76F8\u501F\u4E66\u5427\u3002\u70B9\u8FD9\u91CC\uFF0C\u518D\u70B9\u53D1\u9001\uFF0C\u5C31\u80FD\u770B\u5230\u5F7C\u6B64\u7684\u4E66\u3002\u4E0D\u9700\u8981\u4E0B\u8F7D\u5E94\u7528\uFF1A"
};
const GROUP = {
  en: `Let's lend each other books! Tap this and press send to join "{name}" on Shelf. No app needed. Members see each other's names and books:`,
  he: '\u05D1\u05D5\u05D0\u05D5 \u05E0\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DC\u05E9\u05E0\u05D9! \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D4\u05E6\u05D8\u05E8\u05E3 \u05DC"{name}" \u05D1-Shelf. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4. \u05D7\u05D1\u05E8\u05D9 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E8\u05D5\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05DE\u05D5\u05EA \u05D5\u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05DB\u05D5\u05DC\u05DD:',
  ar: '\u0644\u0646\u064F\u0639\u0650\u0631 \u0628\u0639\u0636\u0646\u0627 \u0643\u062A\u0628\u064B\u0627! \u0627\u0636\u063A\u0637 \u0647\u0646\u0627 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0644\u0627\u0646\u0636\u0645\u0627\u0645 \u0625\u0644\u0649 "{name}" \u0639\u0644\u0649 Shelf. \u0628\u0644\u0627 \u062A\u0637\u0628\u064A\u0642. \u064A\u0631\u0649 \u0627\u0644\u0623\u0639\u0636\u0627\u0621 \u0623\u0633\u0645\u0627\u0621 \u0628\u0639\u0636\u0647\u0645 \u0648\u0643\u062A\u0628\u0647\u0645:',
  es: '\xA1Prest\xE9monos libros! Toca aqu\xED y pulsa enviar para unirte a "{name}" en Shelf. Sin instalar nada. Los miembros ven los nombres y libros de todos:',
  fr: "Pr\xEAtons-nous des livres ! Touchez ce lien et appuyez sur envoyer pour rejoindre \xAB {name} \xBB sur Shelf. Sans application. Les membres voient les noms et les livres de chacun :",
  de: "Lasst uns gegenseitig B\xFCcher verleihen! Tipp hier und sende die Nachricht, um bei \u201E{name}\u201C auf Shelf mitzumachen. Ganz ohne App. Mitglieder sehen die Namen und B\xFCcher der anderen:",
  hi: '\u091A\u0932\u093F\u090F \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u094B \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0909\u0927\u093E\u0930 \u0926\u0947\u0902! Shelf \u092A\u0930 "{name}" \u092E\u0947\u0902 \u091C\u0941\u0921\u093C\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0915\u0947 \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902\u0964 \u0915\u093F\u0938\u0940 \u0910\u092A \u0915\u0940 \u091C\u093C\u0930\u0942\u0930\u0924 \u0928\u0939\u0940\u0902\u0964 \u0938\u0926\u0938\u094D\u092F \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0947 \u0928\u093E\u092E \u0914\u0930 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902:',
  pt: 'Vamos emprestar livros uns aos outros! Toque aqui e envie a mensagem para entrar em "{name}" no Shelf. Sem precisar de app. Os membros veem os nomes e os livros de todos:',
  zh: "\u6211\u4EEC\u6765\u4E92\u76F8\u501F\u4E66\u5427\uFF01\u70B9\u8FD9\u91CC\uFF0C\u518D\u70B9\u53D1\u9001\uFF0C\u5C31\u80FD\u52A0\u5165 Shelf \u4E0A\u7684\u201C{name}\u201D\u3002\u4E0D\u9700\u8981\u4E0B\u8F7D\u5E94\u7528\u3002\u6210\u5458\u53EF\u4EE5\u770B\u5230\u5F7C\u6B64\u7684\u540D\u5B57\u548C\u4E66\uFF1A"
};
const GROUP_GOAL = {
  en: `Help us open "{name}" on Shelf! Once {goal} friends join, we can all borrow each other's books. Tap this and press send to join. No app needed. Members see each other's names and books:`,
  he: '\u05E2\u05D6\u05E8\u05D5 \u05DC\u05E0\u05D5 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05EA "{name}" \u05D1-Shelf! \u05D0\u05D7\u05E8\u05D9 \u05E9-{goal} \u05D7\u05D1\u05E8\u05D9\u05DD \u05DE\u05E6\u05D8\u05E8\u05E4\u05D9\u05DD, \u05DB\u05D5\u05DC\u05E0\u05D5 \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DE\u05D4\u05E9\u05E0\u05D9. \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D4\u05E6\u05D8\u05E8\u05E3. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4. \u05D7\u05D1\u05E8\u05D9 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E8\u05D5\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05DE\u05D5\u05EA \u05D5\u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05DB\u05D5\u05DC\u05DD:',
  ar: '\u0633\u0627\u0639\u062F\u0648\u0646\u0627 \u0639\u0644\u0649 \u0641\u062A\u062D "{name}" \u0639\u0644\u0649 Shelf! \u0639\u0646\u062F\u0645\u0627 \u064A\u0646\u0636\u0645 {goal} \u0623\u0635\u062F\u0642\u0627\u0621\u060C \u064A\u0645\u0643\u0646\u0646\u0627 \u062C\u0645\u064A\u0639\u064B\u0627 \u0627\u0633\u062A\u0639\u0627\u0631\u0629 \u0627\u0644\u0643\u062A\u0628 \u0645\u0646 \u0628\u0639\u0636\u0646\u0627. \u0627\u0636\u063A\u0637 \u0647\u0646\u0627 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0644\u0627\u0646\u0636\u0645\u0627\u0645. \u0628\u0644\u0627 \u062A\u0637\u0628\u064A\u0642. \u064A\u0631\u0649 \u0627\u0644\u0623\u0639\u0636\u0627\u0621 \u0623\u0633\u0645\u0627\u0621 \u0628\u0639\u0636\u0647\u0645 \u0648\u0643\u062A\u0628\u0647\u0645:',
  es: '\xA1Ay\xFAdanos a abrir "{name}" en Shelf! Cuando se unan {goal} amigos, todos podremos prestarnos libros. Toca aqu\xED y pulsa enviar para unirte. Sin instalar nada. Los miembros ven los nombres y libros de todos:',
  fr: "Aidez-nous \xE0 ouvrir \xAB {name} \xBB sur Shelf ! D\xE8s que {goal} amis nous rejoignent, nous pourrons tous nous emprunter des livres. Touchez ce lien et appuyez sur envoyer pour participer. Sans application. Les membres voient les noms et les livres de chacun :",
  de: "Hilf uns, \u201E{name}\u201C auf Shelf zu \xF6ffnen! Sobald {goal} Freunde dabei sind, k\xF6nnen wir alle B\xFCcher voneinander ausleihen. Tipp hier und sende die Nachricht, um mitzumachen. Ganz ohne App. Mitglieder sehen die Namen und B\xFCcher der anderen:",
  hi: 'Shelf \u092A\u0930 "{name}" \u0916\u094B\u0932\u0928\u0947 \u092E\u0947\u0902 \u0939\u092E\u093E\u0930\u0940 \u092E\u0926\u0926 \u0915\u0930\u0947\u0902! {goal} \u0926\u094B\u0938\u094D\u0924\u094B\u0902 \u0915\u0947 \u091C\u0941\u0921\u093C\u0924\u0947 \u0939\u0940 \u0939\u092E \u0938\u092C \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0909\u0927\u093E\u0930 \u0932\u0947 \u0938\u0915\u0947\u0902\u0917\u0947\u0964 \u091C\u0941\u0921\u093C\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0915\u0947 \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902\u0964 \u0915\u093F\u0938\u0940 \u0910\u092A \u0915\u0940 \u091C\u093C\u0930\u0942\u0930\u0924 \u0928\u0939\u0940\u0902\u0964 \u0938\u0926\u0938\u094D\u092F \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0947 \u0928\u093E\u092E \u0914\u0930 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902:',
  pt: 'Ajude a gente a abrir "{name}" no Shelf! Quando {goal} amigos entrarem, todos vamos poder pegar livros emprestados uns dos outros. Toque aqui e envie a mensagem para entrar. Sem precisar de app. Os membros veem os nomes e os livros de todos:',
  zh: "\u5E2E\u6211\u4EEC\u4E00\u8D77\u5F00\u542F Shelf \u4E0A\u7684\u201C{name}\u201D\u5427\uFF01\u6709 {goal} \u4F4D\u670B\u53CB\u52A0\u5165\u540E\uFF0C\u5927\u5BB6\u5C31\u80FD\u4E92\u76F8\u501F\u4E66\u3002\u70B9\u8FD9\u91CC\uFF0C\u518D\u70B9\u53D1\u9001\uFF0C\u5C31\u80FD\u52A0\u5165\u3002\u4E0D\u9700\u8981\u4E0B\u8F7D\u5E94\u7528\u3002\u6210\u5458\u53EF\u4EE5\u770B\u5230\u5F7C\u6B64\u7684\u540D\u5B57\u548C\u4E66\uFF1A"
};
const friendMessage = (code, locale = "en") => `\u{1F4DA} ${FRIEND[locale] || FRIEND.en}
${joinLink(code)}`;
const CONNECT = {
  en: "Connect your WhatsApp to your Shelf account. Tap this, sign in with the email you use on Shelf, and send the message it shows you:",
  he: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D7\u05D1\u05E8 \u05D0\u05EA \u05D4\u05D5\u05D5\u05D0\u05D8\u05E1\u05D0\u05E4 \u05DC\u05D7\u05E9\u05D1\u05D5\u05DF \u05E9\u05DC\u05DA \u05D1-Shelf. \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF, \u05E0\u05DB\u05E0\u05E1\u05D9\u05DD \u05E2\u05DD \u05D4\u05D0\u05D9\u05DE\u05D9\u05D9\u05DC \u05E9\u05DC \u05D4\u05D7\u05E9\u05D1\u05D5\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05E9\u05DE\u05D5\u05E4\u05D9\u05E2\u05D4:",
  ar: "\u064A\u0645\u0643\u0646\u0643 \u0631\u0628\u0637 \u0648\u0627\u062A\u0633\u0627\u0628 \u0628\u062D\u0633\u0627\u0628\u0643 \u0639\u0644\u0649 Shelf. \u0627\u0636\u063A\u0637 \u0647\u0646\u0627\u060C \u0648\u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0627\u0644\u0630\u064A \u062A\u0633\u062A\u062E\u062F\u0645\u0647 \u0639\u0644\u0649 Shelf\u060C \u062B\u0645 \u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u062A\u064A \u062A\u0638\u0647\u0631 \u0644\u0643:",
  es: "Conecta tu WhatsApp a tu cuenta de Shelf. Toca aqu\xED, entra con el correo que usas en Shelf y env\xEDa el mensaje que aparece:",
  fr: "Connecte ton WhatsApp \xE0 ton compte Shelf. Touche ce lien, connecte-toi avec l'e-mail que tu utilises sur Shelf et envoie le message affich\xE9 :",
  de: "Verbinde dein WhatsApp mit deinem Shelf-Konto. Tipp hier, melde dich mit der E-Mail-Adresse an, die du auf Shelf nutzt, und sende die angezeigte Nachricht:",
  hi: "\u0905\u092A\u0928\u093E WhatsApp \u0905\u092A\u0928\u0947 Shelf \u0916\u093E\u0924\u0947 \u0938\u0947 \u091C\u094B\u0921\u093C\u0947\u0902\u0964 \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0947\u0902, Shelf \u0935\u093E\u0932\u0947 \u0908\u092E\u0947\u0932 \u0938\u0947 \u0938\u093E\u0907\u0928 \u0907\u0928 \u0915\u0930\u0947\u0902 \u0914\u0930 \u0926\u093F\u0916\u093E\u092F\u093E \u0917\u092F\u093E \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902:",
  pt: "Conecte seu WhatsApp \xE0 sua conta do Shelf. Toque aqui, entre com o e-mail que voc\xEA usa no Shelf e envie a mensagem que aparecer:",
  zh: "\u628A\u4F60\u7684 WhatsApp \u8FDE\u63A5\u5230\u4F60\u7684 Shelf \u8D26\u6237\u3002\u70B9\u8FD9\u91CC\uFF0C\u7528\u4F60\u5728 Shelf \u4E0A\u7684\u90AE\u7BB1\u767B\u5F55\uFF0C\u7136\u540E\u53D1\u9001\u663E\u793A\u7684\u6D88\u606F\uFF1A"
};
const connectMessage = (locale = "en") => `\u{1F4DA} ${CONNECT[locale] || CONNECT.en}
${Deno.env.get("APP_URL") || "https://shelf.is"}/connect-whatsapp?again=1`;
const groupMessage = (code, name, locale = "en", goal = 0) => `\u{1F4DA} ${((goal ? GROUP_GOAL : GROUP)[locale] || (goal ? GROUP_GOAL : GROUP).en).replace("{name}", () => name).replace("{goal}", String(goal))}
${joinLink(code)}`;
async function friendInvite(entities, user, { reset = false } = {}) {
  const fresh = await entities.User.get(user.id);
  let code = fresh.dewey_code;
  if (!code || reset) {
    code = newCode();
    await entities.User.update(user.id, { dewey_code: code });
  }
  const locale = user.lang || user.locale;
  return { url: joinLink(code), message: friendMessage(code, locale), left: await invitesLeft(entities, user) };
}
const canShareGroup = (group, membership) => !!membership && (membership.role === "admin" || group.members_share !== false);
async function groupInvite(entities, group, locale = "en") {
  let code = group.dewey_code;
  if (!code) {
    code = newCode();
    await entities.LendingGroup.update(group.id, { dewey_code: code });
  }
  return { url: joinLink(code), message: groupMessage(code, group.name, locale, isClosed(group) ? group.goal : 0) };
}
async function findCode(entities, code) {
  const [users, groups] = await Promise.all([
    entities.User.filter({ dewey_code: code }, null, 2),
    entities.LendingGroup.filter({ dewey_code: code }, null, 2)
  ]);
  if (users.length + groups.length !== 1) return {};
  return { inviter: users[0], group: groups[0] };
}
const sameEmail = (a, b) => normEmail(a) === normEmail(b);
async function connectionsOf(entities, email) {
  const all = await entities.Connection.list("-created_date", 5e3);
  return all.filter((c) => sameEmail(c.requester_email, email) || sameEmail(c.recipient_email, email)).map((c) => {
    const mine = sameEmail(c.requester_email, email);
    return {
      id: c.id,
      status: c.status,
      requester_email: c.requester_email,
      email: mine ? c.recipient_email : c.requester_email,
      name: mine ? c.recipient_name : c.requester_name
    };
  });
}
async function keepZone(entities, user, near, options = {}) {
  const zone = guessZone(user, near, options);
  if (zone && zone !== user.zone_guess) await entities.User.update(user.id, { zone_guess: zone });
}
const failed = (e) => console.error("zone guess", e.message);
async function groupZone(entities, members) {
  const emails = members.map((m) => normEmail(m.user_email));
  const zones = emails.length ? (await entities.User.filter({ email: { $in: emails } })).map(sureZone).filter(Boolean) : [];
  const count = (z) => zones.filter((x) => x === z).length;
  return zones.find((z) => count(z) * 2 > zones.length) || null;
}
async function tellTooFar(entities, user, inviter) {
  const name = publicName(user.full_name, "Someone");
  const message = `${name} joined Shelf with your invite link. They're too far away to swap books, so you're not connected.`;
  if ((await entities.Notification.filter({ recipient_email: inviter.email, type: "friend_too_far", message })).length) return;
  await entities.Notification.create({ recipient_email: inviter.email, type: "friend_too_far", title: "Your friend is on Shelf", message, read: false }).catch((e) => console.error("friend_too_far notification", e.message));
  await sendAlert({ asServiceRole: { entities } }, inviter.email, "invite_far", [name], { key: `invite_far:${inviter.id}:${user.id}` });
}
async function joinByCode(entities, user, code, { askArea = false } = {}) {
  const { inviter, group } = await findCode(entities, code);
  if (inviter && !inviter.disabled) {
    if (sameEmail(inviter.email, user.email)) return { kind: "self" };
    const name = publicName(inviter.full_name || inviter.username, "your friend");
    const result = { kind: "friend", id: inviter.id, name, email: inviter.email };
    if (!await letInByFriend(entities, user, inviter)) {
      await entities.User.update(user.id, { invited_code: code });
      return { kind: "no_invites", name };
    }
    const { known, far } = await apart(entities, user.email, inviter.email);
    const existing = (await connectionsOf(entities, user.email)).find((c) => sameEmail(c.email, inviter.email));
    if (far) {
      if (existing?.status !== "accepted") await tellTooFar(entities, user, inviter);
      return { kind: "far", name };
    }
    if (existing?.status === "accepted") return { ...result, already: true };
    if (askArea && !known) return { kind: "ask_area", name };
    const connection = existing ? await entities.Connection.update(existing.id, { status: "accepted", ...sameEmail(existing.requester_email, user.email) && { via_link: "recipient" } }) : await entities.Connection.create({
      requester_email: inviter.email,
      requester_name: inviter.full_name,
      recipient_email: user.email,
      recipient_name: user.full_name,
      status: "accepted",
      via_link: "requester"
    });
    await entities.Notification.create({
      recipient_email: inviter.email,
      type: "friend_joined",
      title: "New friend on Shelf",
      message: `${publicName(user.full_name, "Someone")} used your invite link. You can now see each other's books.`,
      read: false
    }).catch((e) => console.error("friend_joined notification", e.message));
    await sendAlert(
      { asServiceRole: { entities } },
      inviter.email,
      "invite_joined",
      [publicName(user.full_name, "Someone")],
      { key: `invite_joined:${inviter.id}:${user.id}` }
    );
    await keepZone(entities, user, sureZone(inviter)).catch(failed);
    return { ...result, already: false, undo: { kind: "friend", id: connection.id, name } };
  }
  if (group && group.join_link_active) {
    const rows = await entities.GroupMembership.filter({ group_id: group.id });
    const mine = rows.find((m) => sameEmail(m.user_email, user.email));
    if (mine?.status === "removed") return { kind: "removed", name: group.name };
    await letInByGroup(entities, user.email);
    const active = rows.filter((m) => m.status === "active").length;
    const result = { kind: "group", id: group.id, name: group.name };
    if (mine?.status === "active") return { ...result, already: true, members: active, goal: progress(group, active) };
    const membership = await upsertActiveMember({ asServiceRole: { entities } }, {
      group,
      email: user.email,
      name: publicName(user.full_name, "A member"),
      joinMethod: "whatsapp_link",
      invitedBy: group.owner_email
    });
    await tellAdminsJoined(entities, { group, membership, name: user.full_name });
    await groupZone(entities, rows.filter((m) => m.status === "active")).then((zone) => keepZone(entities, user, zone, { group: true })).catch(failed);
    const goal = isClosed(group) ? await goalOf(entities, group.id) : null;
    return { ...result, already: false, members: active + 1, goal, opened: isClosed(group) && !goal ? group.goal : 0, undo: { kind: "group", id: membership.id, name: group.name } };
  }
  return { kind: "invalid" };
}
async function leaveGroup(entities, membership) {
  if (membership.role === "admin" && await adminCount({ asServiceRole: { entities } }, membership.group_id) <= 1) return false;
  await entities.GroupMembership.update(membership.id, { status: "left", role: "member", left_at: (/* @__PURE__ */ new Date()).toISOString() });
  return true;
}
async function leftLately(entities, user, within, now = Date.now()) {
  const rows = await entities.GroupMembership.filter({ user_email: normEmail(user.email) });
  const when = (m) => new Date(m.left_at || m.updated_date || 0).getTime();
  const [membership] = rows.filter((m) => m.status === "left" && now - when(m) < within).sort((a, b) => when(b) - when(a));
  if (!membership) return null;
  const at = when(membership);
  return { membership, at, joinedSince: rows.some((m) => m.status === "active" && new Date(m.joined_at || 0).getTime() > at) };
}
async function bringBack(entities, user, membership) {
  const group = await entities.LendingGroup.get(membership.group_id).catch(() => null);
  if (!group || membership.status !== "left") return null;
  await upsertActiveMember({ asServiceRole: { entities } }, {
    group,
    email: user.email,
    name: membership.user_name || publicName(user.full_name, "A member"),
    joinMethod: membership.join_method,
    invitedBy: membership.invited_by_email || null
  });
  return group.name;
}
async function availableBooks(entities, user, scope = {}, { genres = false } = {}) {
  const found = /* @__PURE__ */ new Map();
  const partners = await allPartners(entities);
  const own = withPartners(partners, [user.email]);
  const add = (books2, extra) => {
    for (const b of books2) {
      if (b.status !== "available" || found.has(b.id) || own.includes(normEmail(b.owner_email))) continue;
      found.set(b.id, {
        book_id: b.id,
        title: b.title,
        author: b.author || "",
        cover: b.cover_image || "",
        status: b.status,
        owner: publicName(b.owner_name, "A member"),
        owner_key: [normEmail(b.owner_email), partners.get(normEmail(b.owner_email)) || ""].sort().join(" "),
        at: b.created_date || "",
        ...genres ? { subjects: b.subjects || [] } : {},
        ...extra
      });
    }
  };
  let people = 0;
  let closed = [];
  if (!scope.group) {
    const emails = scope.friend ? [scope.friend] : (await connectionsOf(entities, user.email)).filter((c) => c.status === "accepted").map((c) => c.email);
    people += emails.length;
    const both = [.../* @__PURE__ */ new Set([...emails.filter(Boolean), ...withPartners(partners, emails)])].filter((e) => !own.includes(normEmail(e)));
    if (both.length) {
      const [books2, users] = await Promise.all([
        entities.Book.filter({ owner_email: { $in: both }, status: "available" }),
        entities.User.filter({ email: { $in: both } })
      ]);
      const nameOf = new Map(users.map((u) => [normEmail(u.email), publicName(u.full_name, "")]));
      const far = await farLibraries(entities, user.email, both);
      add(books2.filter((b) => !far.has(b.library_id)).map((b) => ({ ...b, owner_name: shelfName(partners, (e) => nameOf.get(e), b.owner_email) || b.owner_name || "" })), { source: "friend" });
    }
  }
  if (!scope.friend) {
    const groups = scope.group ? [scope.group] : (await entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" })).map((m) => ({ id: m.group_id, name: m.group_name }));
    people += groups.length;
    for (const g of groups) {
      add(await groupSharedBooks({ asServiceRole: { entities } }, g.id), { source: "group", group_id: g.id, group_name: g.name });
    }
    if (!scope.group) {
      const around = await booksAround(entities, user.email);
      people += around.length;
      for (const b of around) add([{ ...b, owner_name: b.ownerName }], { source: "nearby", near: true, ...b.deposit && { deposit: b.deposit } });
    }
    if (!found.size) closed = (await Promise.all(groups.map(async (g) => ({ name: g.name, ...await goalOf(entities, g.id) })))).filter((g) => g.goal);
  }
  const byOwner = /* @__PURE__ */ new Map();
  for (const b of [...found.values()].sort((a, z) => String(z.at).localeCompare(String(a.at)))) {
    if (!byOwner.has(b.owner_key)) byOwner.set(b.owner_key, []);
    byOwner.get(b.owner_key).push(b);
  }
  const books = [];
  for (let i = 0; books.length < found.size; i++) {
    for (const list of byOwner.values()) if (list[i]) books.push(list[i]);
  }
  return { total: books.length, books: books.map(({ owner_key, at, ...b }) => b), alone: people === 0, closed };
}
export {
  JOIN_WORDS,
  availableBooks,
  bringBack,
  canShareGroup,
  connectMessage,
  connectionsOf,
  friendInvite,
  friendMessage,
  groupInvite,
  groupMessage,
  inviteLang,
  joinByCode,
  joinLink,
  joinPage,
  joinText,
  leaveGroup,
  leftLately,
  newCode,
  readJoinCode
};
