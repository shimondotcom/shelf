// Shelf's translations. English text is the key: t("Add Book") returns the Hebrew
// from ./he.js when the site is in Hebrew, and the English itself otherwise.
//
//   t("Hi {name}", { name })                      text with values
//   tn(count, "{count} book", "{count} books")    singular / plural
//   rich("See the <0>terms</0>.", {}, [<a />])    text with elements inside it
//
// "npm test" fails when a string has no Hebrew. Text built from a variable must be
// passed through t() where the string itself is written.
//
// main.jsx loads the Hebrew dictionary before the app, so t() also works in
// module-level constants. Changing language reloads the page for the same reason.
import { cloneElement, Fragment } from "react";
import { format } from "date-fns";

const STORAGE_KEY = "shelf_language";
const LANGUAGES = ["en", "he"];

function detectLanguage() {
  const fromUrl = new URLSearchParams(window.location.search).get("lang");
  try {
    if (LANGUAGES.includes(fromUrl)) localStorage.setItem(STORAGE_KEY, fromUrl);
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.includes(saved)) return saved;
  } catch { /* storage blocked: fall through */ }
  if (LANGUAGES.includes(fromUrl)) return fromUrl;
  // Browsers report Hebrew as "he" or the older "iw".
  return /^(he|iw)\b/i.test(navigator.language || "") ? "he" : "en";
}

export const lang = detectLanguage();
export const isRtl = lang === "he";
export const dir = isRtl ? "rtl" : "ltr";
// Pass to toLocaleDateString / toLocaleString. undefined = the browser's own format.
export const locale = isRtl ? "he-IL" : undefined;

let messages = {};
let serverPatterns = [];
let dateLocale;

export async function loadLanguage() {
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  if (lang === "en") return;
  const he = await import("./he.js");
  // Keep prefixes like ב-Shelf on one line (U+2060 stops a break after the hyphen).
  messages = Object.fromEntries(
    Object.entries(he.messages).map(([en, text]) => [en, text.replace(/([א-ת]-)(?=\S)/g, "$1\u2060")]),
  );
  dateLocale = he.dateLocale;
  serverPatterns = Object.entries(he.serverMessages).map(([en, translated]) => ({
    names: [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
    regex: new RegExp(`^${en.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("([\\s\\S]+?)")}$`),
    translated,
  }));
  document.title = t("Shelf: lend and borrow books with friends");
  // The site's English fonts have no Hebrew letters.
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@400..700&family=Heebo:wght@300..700&display=swap";
  document.head.append(fonts);
}

// Whether this person picked a language on this device, rather than getting the browser's.
export function hasChosenLanguage() {
  try { return LANGUAGES.includes(localStorage.getItem(STORAGE_KEY)); } catch { return false; }
}

export function setLanguage(next) {
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* ?lang= below still applies it */ }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", next);
  // Reload in place, then main.jsx drops the parameter from the address bar.
  window.location.replace(url);
}

// In Hebrew, isolate inserted text so an English name or title doesn't scramble the sentence.
const isolate = (v) => (isRtl && typeof v === "string" && v ? `\u2068${v}\u2069` : v ?? "");

// A Hebrew prefix takes a hyphen before Latin letters and digits: לנועה, but ל-Sam.
const fill = (text, vars) =>
  vars
    ? text.replace(/([א-ת]?)\{(\w+)\}/g, (all, prefix, name) => {
        if (!(name in vars)) return all;
        const hyphen = prefix && /^[A-Za-z0-9]/.test(vars[name]) ? "-\u2060" : "";
        return prefix + hyphen + isolate(vars[name]);
      })
    : text;

export const t = (text, vars) => fill(messages[text] ?? text, vars);

export const tn = (count, one, other, vars) => t(count === 1 ? one : other, { count, ...vars });

// <0>…</0> wraps text in elements[0]; <0/> drops in an element with no text.
export function rich(text, vars, elements) {
  const render = (s) =>
    s.split(/(<\d+>[\s\S]*?<\/\d+>|<\d+\/>)/).map((part, i) => {
      const m = part.match(/^<(\d+)(?:\/>|>([\s\S]*)<\/\1>$)/);
      if (!m) return <Fragment key={i}>{fill(part, vars)}</Fragment>;
      const el = elements[Number(m[1])];
      return m[2] === undefined ? cloneElement(el, { key: i }) : cloneElement(el, { key: i }, render(m[2]));
    });
  return render(messages[text] ?? text);
}

const localDate = (text) => {
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? text : d.toLocaleDateString(locale);
};

// Notifications and errors arrive from the server as finished English sentences.
// In Hebrew, match them against the known sentences; anything unknown stays as it is.
export function tServer(text) {
  if (!text || typeof text !== "string" || !serverPatterns.length) return text;
  if (messages[text]) return messages[text];
  for (const { regex, names, translated } of serverPatterns) {
    const m = text.match(regex);
    if (m) return fill(translated, Object.fromEntries(names.map((n, i) => [n, n === "due" ? localDate(m[i + 1]) : m[i + 1]])));
  }
  return text;
}

// date-fns patterns used on the site, in the order Hebrew writes them.
const HE_PATTERNS = { "MMM d": "d בMMM", "MMM d, yyyy": "d בMMM yyyy", "MMMM d, yyyy": "d בMMMM yyyy" };
export const formatDate = (date, pattern) =>
  isRtl ? format(date, HE_PATTERNS[pattern] || pattern, { locale: dateLocale }) : format(date, pattern);

export const dateFnsOptions = () => (dateLocale ? { locale: dateLocale } : {});
