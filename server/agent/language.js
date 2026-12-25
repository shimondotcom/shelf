// "English please", "why are you writing Hebrew?", "no hables francés": people telling Dewey
// which language to write in. Short messages are read here, in any of the nine languages;
// longer ones by the model (the "language" intent in interpret.js). A message counts only
// when every word in it is about this, so "a Hebrew dictionary" stays a book.
import { REPLIES, currentLang, detectLang, say } from './lang.js';
import { userLang } from '../shared/emailLanguage.js';

export const LANGS = ['en', ...Object.keys(REPLIES)];

const ARABIC = { أ: 'ا', إ: 'ا', آ: 'ا', ى: 'ي', ة: 'ه' };
// Without capitals, accents, the Hindi dot and Arabic spelling variants.
const fold = (s) => s.toLowerCase().replace(/’/g, "'").replace(/[أإآىة]/g, (c) => ARABIC[c]).normalize('NFD').replace(/[\u0300-\u036f\u093c]/g, '').normalize('NFC').replace(/ß/g, 'ss');
const list = (s) => fold(s).split(/\s+/).filter(Boolean);

const NAMES = Object.entries({
  en: 'english inglés anglais englisch inglês אנגלית انجليزي انجليزية الانجليزية अंग्रेज़ी इंग्लिश 英语 英文',
  he: 'hebrew ivrit hebreo hébreu hebräisch hebraico עברית עיברית عبري عبرية العبرية हिब्रू 希伯来语 希伯来文',
  ar: 'arabic árabe arabe arabisch ערבית عربي عربية العربية अरबी 阿拉伯语 阿拉伯文',
  de: 'german alemán allemand deutsch alemão גרמנית الماني المانية الالمانية जर्मन 德语 德文',
  es: 'spanish español espagnol spanisch espanhol castellano ספרדית اسباني اسبانية الاسبانية स्पेनिश 西班牙语 西班牙文',
  fr: 'french francés français französisch francês צרפתית فرنسي فرنسية الفرنسية फ्रेंच 法语 法文',
  hi: 'hindi hindí הינדי هندي هندية الهندية हिंदी हिन्दी 印地语',
  pt: 'portuguese portugués portugais portugiesisch português פורטוגזית برتغالي برتغالية البرتغالية पुर्तगाली 葡萄牙语 葡萄牙文',
  zh: 'chinese mandarin chino chinois chinesisch chinês סינית صيني صينية الصينية चीनी 中文 汉语 普通话',
}).flatMap(([lang, names]) => list(names).map((name) => [name, lang]));
const NAME = new Map(NAMES);

const WHY = new Set(list(`why how come warum wieso weshalb pourquoi porque למה מדוע لماذا ليش ليه क्यों 为什么 怎么 干嘛`));
const NOT = new Set(list(`no not don't dont do'nt can't cant cannot didn't doesn't aren't arent isn't stop never instead
  nunca deja ne n'écris n'écrivez pas arrête arrêtez plus jamais nicht kein keine não nao pare לא אל תפסיק די לא לא
  لا لم ليس توقف नहीं मत ना 不要 不会 不懂 别 不`));
const FILL = new Set(list(`please pls i you u me to in into with a the is are am do does can could would will want like prefer need speak speaking talk talking write writing
  writes reply replying answer answering respond responding text texting message messaging switch change use using understand know read only just now from on back again and or but
  ok okay hey hi dewey instead of language thanks it's i'm you're that this us my rather so all suddenly
  por favor en al el la a me te tú tu usted yo que qué puedes puede podrías hablas habla hable háblame hablar escribes escribe escriba escríbeme escribir escribiendo escribiéndome estás está respondes responde respóndeme contesta entiendo hablo sé quiero prefiero solo sólo ahora cambia idioma
  s'il te vous plaît svp plait est-ce peux pouvez pouvez-vous peux-tu parle parles parlez parlez-vous parler parle-moi parlez-moi écris écrivez écris-moi écrivez-moi écrire réponds répondez réponds-moi répondez-moi répondre je j'écris comprends veux voudrais préfère seulement maintenant langue tu m'écris m'écrivez m'écris-tu écrivez-vous écris-tu passe passez merci
  bitte auf ins du ich mir mit kannst können könntest sprich sprichst sprechen spreche rede reden schreib schreibe schreibst schreiben antworte antwortest antworten verstehe kann will möchte lieber nur jetzt wechsle wechseln sprache danke denn
  em para você voce o um pode poderia fala fale falar falo falando escreve escreva escrever escrevendo responda responde responder respondendo entendo sei quero prefiro só agora mude língua idioma comigo está
  בבקשה נא אפשר אני אתה את לי איתי אליי אלי רק עכשיו תכתוב תכתבי תכתבו כתוב לכתוב כותב כותבת כותבים תענה תעני ענה לענות עונה תדבר תדברי דבר לדבר מדבר מדברת יודע יודעת מבין מבינה קורא קוראת רוצה מעדיף מעדיפה תעבור לעבור שפה היי דיואי תודה יכול יכולה פתאום זה
  من فضلك لو سمحت رجاء ارجو انا انت لي معي الي فقط الان اكتب اكتبي تكتب الكتابة تتكلم تكلم اتكلم تحدث تتحدث اتحدث رد ترد اجب تجيب افهم اعرف اريد افضل هل يمكنك ممكن باللغة اللغة لغة شكرا ديوي
  कृपया प्लीज़ में मुझे मुझसे से मैं आप तुम आपको हमें लिखो लिखें लिखिए लिख लिखते रहे रहा रही हैं है हो हूँ हूं बोलो बोलें बोलिए बात करो करें कीजिए जवाब दो दें दीजिए सकते सकता सकती समझता समझती समझ आता आती चाहिए अब सिर्फ क्या भाषा जानता जानती पढ़ धन्यवाद
  请 用 说 讲 写 写给我 回复 回答 跟我 和我 给我 你 我 可以 能 吗 改 换 成 改成 换成 吧 会 想 要 谢谢 只 现在 在 看 懂 听 呢 啊 一下 麻烦 是 总`));

const HAN = new RegExp([...NAME.keys(), ...WHY, ...NOT, ...FILL].filter((w) => /^\p{Script=Han}+$/u.test(w)).sort((a, b) => b.length - a.length).join('|'), 'gu');

// The language a word names: "עברית", "בעברית", "بالعربية".
const named = (w) => NAME.get(w) || (/^[בלהמ]/.test(w) && NAME.get(w.slice(1).replace(/^-/, ''))) || (/^[بل]/.test(w) && (NAME.get(w.slice(1)) || NAME.get(w.replace(/^لل/, 'ال')))) || null;

// { lang, sorry } when they ask for a language, or object to the one he used; `lang` is null
// when it isn't clear which they'd like. null when the message is about something else.
export function readLanguage(text, state = {}, user = {}) {
  const words = fold(String(text || '')).replace(HAN, ' $& ').match(/[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*/gu) || [];
  if (!words.length || words.length > 14) return null;
  const langs = [...new Set(words.map(named).filter(Boolean))];
  if (!langs.length || langs.length > 2) return null;
  if (!words.every((w) => named(w) || WHY.has(w) || NOT.has(w) || FILL.has(w))) return null;
  const why = words.some((w) => WHY.has(w)) || /\bpor que\b/.test(words.join(' '));
  const not = words.some((w) => NOT.has(w));
  const current = currentLang(state, user);
  if (!why && !not) return langs.length === 1 ? { lang: langs[0], sorry: false } : null;
  // "English, not Hebrew", "why Hebrew and not English?"
  if (langs.length === 2) return { lang: langs.includes(current) ? langs.find((l) => l !== current) : null, sorry: true };
  // "Why don't you write in English?"
  if (why && not) return { lang: langs[0], sorry: true };
  // "Why are you writing Hebrew?", "no Hebrew": anything but that one.
  const [wrong] = langs;
  const lang = [detectLang(text), current, userLang(user), 'en'].find((l) => l && l !== wrong) || null;
  return { lang: detectLang(text) === wrong ? null : lang, sorry: true };
}

// He says it in the language they'll get from here on.
export function languageReply({ lang, sorry }, current) {
  if (!lang) return say(current, 'I answer in the language you write in: English, Hebrew, Arabic, Spanish, French, German, Hindi, Portuguese or Chinese. Which would you like?');
  return sorry
    ? say(lang, "Sorry about that! I'll write in English. I always answer in the language you write in.")
    : say(lang, "Sure! I'll write in English. I always answer in the language you write in.");
}
