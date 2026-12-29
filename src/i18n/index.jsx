// Shelf's translations. English text is the key: t("Add books") returns the text from
// the dictionary of the site's language (./he.js, ./fr.js, …), or the English itself.
//
//   t("Hi {name}", { name })                      text with values
//   tn(count, "{count} book", "{count} books")    singular / plural
//   rich("See the <0>terms</0>.", {}, [<a />])    text with elements inside it
//
// A translation is a string, or, where a count changes the word more than English does,
// its plural forms: { two: "كتابان", few: "{count} كتب", other: "{count} كتاب" }.
//
// "npm test" fails when a string is missing in any language. Text built from a variable must be
// passed through t() where the string itself is written.
//
// main.jsx loads the dictionary before the app, so t() also works in
// module-level constants. Changing language reloads the page for the same reason.
import { cloneElement, Fragment } from "react";
import { format } from "date-fns";

const STORAGE_KEY = "shelf_language";

// Every language of the site, with its name written in that language. To add one, add it
// here, its settings in SETTINGS, and its dictionary as ./<code>.js.
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "he", name: "עברית" },
  { code: "ar", name: "العربية" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "de", name: "Deutsch" },
  { code: "hi", name: "हिन्दी" },
  { code: "pt", name: "Português" },
  { code: "zh", name: "中文" },
];
export const isLanguage = (code) => LANGUAGES.some((l) => l.code === code);

// locale: for toLocaleDateString / toLocaleString.
// dates: how the date-fns patterns used on the site are written in that language.
// fonts: Google fonts for letters the site's own fonts don't have (see index.css).
const SETTINGS = {
  he: {
    locale: "he-IL",
    rtl: true,
    dates: { "MMM d": "d בMMM", "MMM d, yyyy": "d בMMM yyyy", "MMMM d, yyyy": "d בMMMM yyyy" },
    fonts: "family=Frank+Ruhl+Libre:wght@400..700&family=Heebo:wght@300..700",
  },
  ar: {
    locale: "ar-u-nu-latn",
    rtl: true,
    dates: { "MMM d": "d MMM", "MMM d, yyyy": "d MMM yyyy", "MMMM d, yyyy": "d MMMM yyyy" },
    fonts: "family=Noto+Naskh+Arabic:wght@400..700&family=Noto+Sans+Arabic:wght@300..700",
  },
  es: {
    locale: "es",
    dates: { "MMM d": "d MMM", "MMM d, yyyy": "d MMM yyyy", "MMMM d, yyyy": "d 'de' MMMM 'de' yyyy" },
  },
  fr: {
    locale: "fr-FR",
    dates: { "MMM d": "d MMM", "MMM d, yyyy": "d MMM yyyy", "MMMM d, yyyy": "d MMMM yyyy" },
  },
  de: {
    locale: "de-DE",
    dates: { "MMM d": "d. MMM", "MMM d, yyyy": "d. MMM yyyy", "MMMM d, yyyy": "d. MMMM yyyy" },
  },
  hi: {
    locale: "hi-IN",
    dates: { "MMM d": "d MMM", "MMM d, yyyy": "d MMM yyyy", "MMMM d, yyyy": "d MMMM yyyy" },
    fonts: "family=Noto+Serif+Devanagari:wght@400..700&family=Noto+Sans+Devanagari:wght@300..700",
  },
  pt: {
    locale: "pt-BR",
    dates: { "MMM d": "d MMM", "MMM d, yyyy": "d MMM yyyy", "MMMM d, yyyy": "d 'de' MMMM 'de' yyyy" },
  },
  zh: {
    locale: "zh-CN",
    dates: { "MMM d": "M月d日", "MMM d, yyyy": "yyyy年M月d日", "MMMM d, yyyy": "yyyy年M月d日" },
  },
};

function detectLanguage() {
  const fromUrl = new URLSearchParams(window.location.search).get("lang");
  const watching = window.location.pathname.match(/^\/watch\/(\w+)\/?$/)?.[1];
  try {
    if (isLanguage(fromUrl)) localStorage.setItem(STORAGE_KEY, fromUrl);
    // The video Dewey links to (/watch/he) is in the language of the chat. It isn't a choice for
    // the rest of the site, so it isn't saved.
    else if (isLanguage(watching)) return watching;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch { /* storage blocked: fall through */ }
  if (isLanguage(fromUrl)) return fromUrl;
  if (isLanguage(watching)) return watching;
  // The first of the browser's languages that we have. "iw" is the older code for Hebrew.
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language || ""];
  return preferred
    .map((tag) => tag.toLowerCase().split("-")[0].replace(/^iw$/, "he"))
    .find(isLanguage) || "en";
}

export const lang = detectLanguage();
const settings = SETTINGS[lang] || {};
export const isRtl = !!settings.rtl;
export const dir = isRtl ? "rtl" : "ltr";
// Pass to toLocaleDateString / toLocaleString. undefined = the browser's own format.
export const locale = settings.locale;
const plurals = new Intl.PluralRules(lang);

// One file per language; only the one in use is downloaded.
const dictionaries = import.meta.glob("./*.js");
let messages = {};
let serverPatterns = [];
let dateLocale;

export async function loadLanguage() {
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  if (lang === "en") return;
  // Stop the browser from translating the page back into its own language. English pages
  // stay translatable, for people whose language we don't have.
  document.documentElement.translate = false;
  const meta = document.createElement("meta");
  meta.name = "google";
  meta.content = "notranslate";
  document.head.append(meta);
  const dictionary = await dictionaries[`./${lang}.js`]();
  // Keep prefixes like ב-Shelf on one line (U+2060 stops a break after the hyphen).
  messages = Object.fromEntries(
    Object.entries(dictionary.messages).map(([en, text]) => [
      en,
      typeof text === "string" ? text.replace(/([א-ת]-)(?=\S)/g, "$1\u2060") : text,
    ]),
  );
  dateLocale = dictionary.dateLocale;
  serverPatterns = Object.entries(dictionary.serverMessages).map(([en, translated]) => ({
    names: [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
    regex: new RegExp(`^${en.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("([\\s\\S]+?)")}$`),
    translated,
  }));
  document.title = t("Shelf: lend and borrow books with friends");
  if (settings.fonts) {
    const fonts = document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.href = `https://fonts.googleapis.com/css2?${settings.fonts}&display=swap`;
    document.head.append(fonts);
  }
}

// Whether this person picked a language on this device, rather than getting the browser's.
export function hasChosenLanguage() {
  try { return isLanguage(localStorage.getItem(STORAGE_KEY)); } catch { return false; }
}

export function setLanguage(next) {
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* ?lang= below still applies it */ }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", next);
  // Reload in place, then main.jsx drops the parameter from the address bar.
  window.location.replace(url);
}

// In right-to-left languages, isolate inserted text so an English name or title doesn't scramble the sentence.
const isolate = (v) => (isRtl && typeof v === "string" && v ? `\u2068${v}\u2069` : v ?? "");

// A Hebrew prefix takes a hyphen before Latin letters and digits: לנועה, but ל-Sam.
const fill = (text, vars) =>
  vars
    ? text.replace(/([א-ת]?)\{(\w+)\}/g, (all, prefix, name) => {
        if (!(name in vars)) return all;
        const hyphen = prefix && /^\u2068*[A-Za-z0-9]/.test(vars[name]) ? "-\u2060" : "";
        return prefix + hyphen + isolate(vars[name]);
      })
    : text;

// The translation of a text, in the plural form its {count} needs.
function translate(text, vars) {
  const m = messages[text] ?? text;
  return typeof m === "string" ? m : m[plurals.select(Number(vars?.count))] ?? m.other;
}

export const t = (text, vars) => fill(translate(text, vars), vars);

// Which numbers count as singular depends on the language: French says "0 livre".
export const tn = (count, one, other, vars) =>
  t(plurals.select(Number(count)) === "one" ? one : other, { count, ...vars });

// <0>…</0> wraps text in elements[0]; <0/> drops in an element with no text.
export function rich(text, vars, elements) {
  const render = (s) =>
    s.split(/(<\d+>[\s\S]*?<\/\d+>|<\d+\/>)/).map((part, i) => {
      const m = part.match(/^<(\d+)(?:\/>|>([\s\S]*)<\/\1>$)/);
      if (!m) return <Fragment key={i}>{fill(part, vars)}</Fragment>;
      const el = elements[Number(m[1])];
      return m[2] === undefined ? cloneElement(el, { key: i }) : cloneElement(el, { key: i }, render(m[2]));
    });
  return render(translate(text, vars));
}

const localDate = (text) => {
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? text : d.toLocaleDateString(locale);
};

// Notifications and errors arrive from the server as finished English sentences.
// In other languages, match them against the known sentences; anything unknown stays as it is.
export function tServer(text) {
  if (!text || typeof text !== "string" || !serverPatterns.length) return text;
  if (typeof messages[text] === "string") return messages[text];
  for (const { regex, names, translated } of serverPatterns) {
    const m = text.match(regex);
    if (m) return fill(translated, Object.fromEntries(names.map((n, i) => [n, n === "due" ? localDate(m[i + 1]) : m[i + 1] === "Someone from WhatsApp" ? t(m[i + 1]) : m[i + 1]])));
  }
  return text;
}

export const formatDate = (date, pattern) =>
  format(date, settings.dates?.[pattern] || pattern, dateFnsOptions());

export const dateFnsOptions = () => (dateLocale ? { locale: dateLocale } : {});
