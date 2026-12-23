// Text lookup for emails. See emailLanguage.ts for how emails use it.
import { messages } from "./emailHebrew.ts";

// Keep an inserted name or title from scrambling the right-to-left sentence around it.
const isolate = (value) => `\u2068${value}\u2069`;

// A Hebrew prefix takes a hyphen before Latin letters and digits: לנועה, but ל-Sam.
function fillHebrew(text, vars) {
  return text.replace(/([א-ת]?)\{(\w+)\}/g, (all, prefix, name) => {
    if (!(name in vars)) return all;
    const value = String(vars[name] ?? "");
    const visible = value.replace(/<[^>]*>/g, "");
    return prefix + (prefix && /^[A-Za-z0-9]/.test(visible) ? "-" : "") + (visible ? isolate(value) : value);
  });
}

const fillEnglish = (text, vars) => text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name] ?? "") : all));

export function translator(lang) {
  const hebrew = lang === "he";
  const t = (text, vars = {}) => (hebrew ? fillHebrew(messages[text] ?? text, vars) : fillEnglish(text, vars));
  return {
    t,
    // Names, titles and notes shown on their own line, so "Who Goes There?" keeps its "?" at the end.
    asIs: (text) => (hebrew && text ? isolate(text) : text),
    // Singular / plural: tn(3, "{count} day", "{count} days")
    tn: (count, one, other, vars = {}) => t(count === 1 ? one : other, { count, ...vars }),
    // Mail apps guess a subject's direction from its first letter, which may be an English title.
    subjectLine: (text) => (hebrew ? `\u200F${text}` : text),
    formatDate: (date, options = undefined) => new Date(date).toLocaleDateString(hebrew ? "he-IL" : "en-US", options),
  };
}
