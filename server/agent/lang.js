// Dewey answers in the language of the message: by its script (Hebrew, Arabic, Hindi,
// Chinese), by everyday words for the languages in Latin letters, and otherwise in the
// language of the conversation so far, or the person's site language (users.locale).
//
// Adding a message: write the English with {placeholders} inside say(lang, '…', vars),
// and add the same English as a key in he.js, ar.js, de.js, es.js, fr.js, hi.js, pt.js and zh.js
// with its translation. Hebrew speaks to people in the plural (אתם), Dewey is דיואי, Shelf
// stays "Shelf". tests/agent.test.mjs fails when a say('…') key is missing somewhere.
// A word a message tells people to write must be understood too: see words.js.
import { userLang } from '../shared/emailLanguage.js';
import { inviteLang, readJoinCode } from '../shared/invites.js';
import { claimLang } from '../shared/loanLinks.js';
import { AR } from './ar.js';
import { DE } from './de.js';
import { ES } from './es.js';
import { FR } from './fr.js';
import { HE } from './he.js';
import { HI } from './hi.js';
import { PT } from './pt.js';
import { ZH } from './zh.js';

export const REPLIES = { he: HE, ar: AR, de: DE, es: ES, fr: FR, hi: HI, pt: PT, zh: ZH };

const SCRIPTS = [
  ['he', /[\u0590-\u05FF]/],
  ['ar', /\p{Script=Arabic}/u],
  ['hi', /\p{Script=Devanagari}/u],
  ['zh', /\p{Script=Han}/u],
];

// Words people use when talking to someone, not ones that mostly turn up in book titles:
// "Les Misérables" doesn't make a chat French.
const EVERYDAY = {
  en: "hi hey hello check checking hiya have has anyone anybody someone somebody who who's looking find search borrow lend want would like can could do does did invite books help yes yep yeah sure thanks thank please my your what how where which i'm i'd add remove leave start stop undo more friends group link sign login skip none is deposit card disconnect photo never why are you you're writing write page reading finished it's don't didn't can't isn't wasn't that's wrong helpful misunderstood gave returned lent remind tell know need much many now today yesterday already still they",
  es: 'hola buenas gracias quiero quisiera busco buscar alguien quien quién tiene tienen tengo puedo puedes podrias podrías libros libro mis tus prestar prestado pedir enviar agregar invitar ayuda sí cómo dónde qué está estoy usted ustedes deshacer unirme conectar porqué escribes escribe página leyendo leo terminé ahora puede presté devolvió',
  fr: "bonjour bonsoir salut coucou merci je j'ai j'aimerais cherche chercher quelqu'un qui livres livre mes vos veux voudrais peux puis-je emprunter prêter preter ajouter inviter aide oui vous avez-vous est-ce êtes où comment d'accord rejoindre annuler connecter pourquoi écris écrivez tu page lis lire maintenant terminé prêté rendu suis",
  // No "hat", "mein" or "und": they turn up in titles ("The Cat in the Hat").
  de: 'hallo moin servus danke bitte ich mir mich suche suchen jemand wer habe hast hätte habt buch bücher meine meinen dein deine möchte würde gern gerne kann kannst ausleihen leihen verleihen einladen hinzufügen entfernen verlassen hilfe ja nein rückgängig abbrechen verbinden trennen kaution warum schreibst schreib schreiben seite jetzt lese gelesen fertig bin bist nicht verliehen',
  pt: 'oi olá ola obrigado obrigada quero queria procuro procurando alguém alguem quem tem têm tenho posso você voce vocês livros livro meus minha emprestar emprestado pegar adicionar convidar ajuda sim não nao como onde está estou desfazer entrar conectar porquê escreve escrevendo página lendo terminei agora emprestei devolveu',
};
// Words that show the Hebrew, Arabic, Hindi or Chinese in a message is what they're saying,
// not just a title in it.
const TALK = /(?<!\p{L})(?:יש|מי|מישהו|למישהו|אני|אתה|את|רוצה|מחפש|מחפשת|אפשר|לי|שלי|קורא|קוראת|קראתי|סיימתי|עמוד|בבקשה|תודה|הספר|هل|من|عند|عندي|لدي|لدى|اريد|أريد|انا|أنا|كتاب|شكرا|صفحة|क्या|है|हैं|किसी|मुझे|मैं|चाहिए|किताब|पास)(?!\p{L})|[谁吗我你]|[\u0600-\u06ff]؟/u;
const VOCABULARY = Object.fromEntries(Object.entries(EVERYDAY).map(([lang, words]) => [lang, new Set(words.split(' '))]));

// The language a message is in, or null when it doesn't say ("ok", "Dune", a number).
// `current` settles a tie, such as a word Spanish and Portuguese share.
// "/books", from the list of commands set at Meta (CLAUDE.md).
export const SLASH = /^\/([a-z]+)$/i;

export function detectLang(text, current = null) {
  const t = String(text || '').replace(/’/g, "'");
  if (SLASH.test(t.trim())) return null;
  // An invite link's text was written by the link, in the language of whoever shared it.
  const link = readJoinCode(t) ? inviteLang(t) : claimLang(t);
  if (link !== undefined) return link;
  const script = SCRIPTS.find(([, re]) => re.test(t));
  const words = t.toLowerCase().normalize('NFC').match(/[\p{L}]+(?:['-]\p{L}+)*/gu) || [];
  const scores = Object.entries(VOCABULARY).map(([lang, known]) => [lang, words.filter((w) => known.has(w)).length]);
  const best = Math.max(...scores.map(([, n]) => n));
  // "Who has ספר הזוהר?" is an English question about a Hebrew title.
  const about = script && best >= 2 && !TALK.test(t) && Object.values(VOCABULARY).some((v) => v.has(words.filter((w) => w !== 'dewey')[0]));
  if (script && !about) return script[0];
  if (!best) return /[¿¡]/.test(t) ? 'es' : null;
  const top = scores.filter(([, n]) => n === best).map(([lang]) => lang);
  return top.includes(current) ? current : top[0];
}

// The language they're using so far: this conversation's, else the site's.
export const currentLang = (state = {}, user = {}) => state.lang || userLang(user);

export function chooseLang(text, state = {}, user = {}) {
  const current = currentLang(state, user);
  return detectLang(text, current) || current;
}

// A Hebrew prefix letter takes a hyphen only before Latin letters or digits: "למאיה",
// but "ל-Sam" and "ל-3" (same rule as src/i18n). Write the Hebrew without the hyphen.
const fill = (s, vars) => s.replace(/([א-ת]?)\{(\w+)\}/g, (m, prefix, k) => {
  if (vars[k] === undefined) return m;
  const v = String(vars[k]);
  return prefix + (prefix && /^[A-Za-z0-9]/.test(v) ? '-' : '') + v;
});

export function say(lang, en, vars = {}) {
  return fill(REPLIES[lang]?.[en] ?? en, vars);
}

// Two English forms, by count: sayN(lang, n, '{count} book', '{count} books', vars).
export function sayN(lang, n, one, many, vars = {}) {
  return say(lang, n === 1 ? one : many, { count: n, ...vars });
}

const AND = { en: ' and ', he: ' ו', ar: ' و', es: ' y ', fr: ' et ', de: ' und ', hi: ' और ', pt: ' e ', zh: '和' };
export const joinTwo = (lang, items) => items.join(AND[lang] || AND.en);
