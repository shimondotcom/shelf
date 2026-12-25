import { messages as ar } from "./emailArabic.js";
import { messages as de } from "./emailGerman.js";
import { messages as es } from "./emailSpanish.js";
import { messages as fr } from "./emailFrench.js";
import { messages as he } from "./emailHebrew.js";
import { messages as hi } from "./emailHindi.js";
import { messages as pt } from "./emailPortuguese.js";
import { messages as zh } from "./emailChinese.js";
const dictionaries = { ar, de, es, fr, he, hi, pt, zh };
const DATES = { en: "en-US", ar: "ar-u-nu-latn", es: "es", fr: "fr-FR", de: "de-DE", he: "he-IL", hi: "hi-IN", pt: "pt-BR", zh: "zh-CN" };
const EMAIL_LANGS = Object.keys(DATES);
const isRtl = (lang) => lang === "he" || lang === "ar";
const isolate = (value) => `\u2068${value}\u2069`;
function fillRtl(text, vars) {
  return text.replace(/([א-ת]?)((?:<\w+>)*)\{(\w+)\}/g, (all, prefix, tags, name) => {
    if (!(name in vars)) return all;
    const value = String(vars[name] ?? "");
    const visible = value.replace(/<[^>]*>/g, "");
    return prefix + (prefix && /^[A-Za-z0-9]/.test(visible) ? "-" : "") + tags + (visible ? isolate(value) : value);
  });
}
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, name) => name in vars ? String(vars[name] ?? "") : all);
function translator(lang) {
  const rtl = isRtl(lang);
  const t = (text, vars = {}) => {
    let found = dictionaries[lang]?.[text] ?? text;
    if (typeof found !== "string") found = found[new Intl.PluralRules(lang).select(vars.count)] ?? found.other;
    return (rtl ? fillRtl : fill)(found, vars);
  };
  return {
    t,
    // Names, titles and notes shown on their own line, so "Who Goes There?" keeps its "?" at the end.
    asIs: (text) => rtl && text ? isolate(text) : text,
    // Singular / plural: tn(3, "{count} day", "{count} days")
    tn: (count, one, other, vars = {}) => t(count === 1 ? one : other, { count, ...vars }),
    // Mail apps guess a subject's direction from its first letter, which may be an English title.
    subjectLine: (text) => rtl ? `\u200F${text}` : text,
    formatDate: (date, options = void 0) => new Date(date).toLocaleDateString(DATES[lang] || DATES.en, options)
  };
}
export {
  EMAIL_LANGS,
  isRtl,
  translator
};
