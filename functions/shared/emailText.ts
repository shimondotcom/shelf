// Text lookup for emails. See emailLanguage.ts for how emails use it.
import { messages as ar } from "./emailArabic.ts";
import { messages as de } from "./emailGerman.ts";
import { messages as es } from "./emailSpanish.ts";
import { messages as fr } from "./emailFrench.ts";
import { messages as he } from "./emailHebrew.ts";
import { messages as hi } from "./emailHindi.ts";
import { messages as pt } from "./emailPortuguese.ts";
import { messages as zh } from "./emailChinese.ts";

const dictionaries = { ar, de, es, fr, he, hi, pt, zh };
// The languages emails come in, and how each writes dates.
const DATES = { en: "en-US", ar: "ar-u-nu-latn", es: "es", fr: "fr-FR", de: "de-DE", he: "he-IL", hi: "hi-IN", pt: "pt-BR", zh: "zh-CN" };
export const EMAIL_LANGS = Object.keys(DATES);
export const isRtl = (lang) => lang === "he" || lang === "ar";

// Keep an inserted name or title from scrambling the right-to-left sentence around it.
const isolate = (value) => `\u2068${value}\u2069`;

// A Hebrew prefix takes a hyphen before Latin letters and digits: לנועה, but ל-Sam. There may
// be a tag between them: ל<strong>{name}</strong>.
function fillRtl(text, vars) {
  return text.replace(/([א-ת]?)((?:<\w+>)*)\{(\w+)\}/g, (all, prefix, tags, name) => {
    if (!(name in vars)) return all;
    const value = String(vars[name] ?? "");
    const visible = value.replace(/<[^>]*>/g, "");
    return prefix + (prefix && /^[A-Za-z0-9]/.test(visible) ? "-" : "") + tags + (visible ? isolate(value) : value);
  });
}

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name] ?? "") : all));

export function translator(lang) {
  const rtl = isRtl(lang);
  const t = (text, vars = {}) => {
    let found = dictionaries[lang]?.[text] ?? text;
    // Arabic has more plural forms than "one" and "other".
    if (typeof found !== "string") found = found[new Intl.PluralRules(lang).select(vars.count)] ?? found.other;
    return (rtl ? fillRtl : fill)(found, vars);
  };
  return {
    t,
    // Names, titles and notes shown on their own line, so "Who Goes There?" keeps its "?" at the end.
    asIs: (text) => (rtl && text ? isolate(text) : text),
    // Singular / plural: tn(3, "{count} day", "{count} days")
    tn: (count, one, other, vars = {}) => t(count === 1 ? one : other, { count, ...vars }),
    // Mail apps guess a subject's direction from its first letter, which may be an English title.
    subjectLine: (text) => (rtl ? `\u200F${text}` : text),
    formatDate: (date, options = undefined) => new Date(date).toLocaleDateString(DATES[lang] || DATES.en, options),
  };
}
