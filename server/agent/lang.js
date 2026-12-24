// Dewey answers in the language of the message: Hebrew if it has Hebrew letters,
// English if it has Latin ones, otherwise the language of the conversation so far
// (or the person's site language, users.locale).
//
// Adding a message: write the English with {placeholders} inside say(lang, '…', vars),
// and add the same English as a key in he.js with its Hebrew. Hebrew speaks to people
// in the plural (אתם), Dewey is דיואי, Shelf stays "Shelf". tests/agent.test.mjs fails
// when a say('…') key has no Hebrew.
import { HE } from './he.js';

export const HEBREW = /[\u0590-\u05FF]/;

export function detectLang(text) {
  const t = String(text || '');
  if (HEBREW.test(t)) return 'he';
  if (/[A-Za-z]{2,}/.test(t)) return 'en';
  return null;
}

// This message's language: its script, else the conversation's, else the site's.
export function chooseLang(text, state = {}, user = {}) {
  return detectLang(text) || state.lang || (String(user.locale || '').startsWith('he') ? 'he' : 'en');
}

// A Hebrew prefix letter takes a hyphen only before Latin letters or digits: "למאיה",
// but "ל-Sam" and "ל-3" (same rule as src/i18n). Write the Hebrew without the hyphen.
const fill = (s, vars) => s.replace(/([א-ת]?)\{(\w+)\}/g, (m, prefix, k) => {
  if (vars[k] === undefined) return m;
  const v = String(vars[k]);
  return prefix + (prefix && /^[A-Za-z0-9]/.test(v) ? '-' : '') + v;
});

export function say(lang, en, vars = {}) {
  const s = lang === 'he' && HE[en] !== undefined ? HE[en] : en;
  return fill(s, vars);
}

// Two English forms, by count: sayN(lang, n, '{count} book', '{count} books', vars).
export function sayN(lang, n, one, many, vars = {}) {
  return say(lang, n === 1 ? one : many, { count: n, ...vars });
}

// "A, B and C" / "A, B ו-C"
export function joinList(lang, items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')}${lang === 'he' ? ' ו-' : ' and '}${items[items.length - 1]}`;
}
