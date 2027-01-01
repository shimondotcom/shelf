// Writes ios/Shelf/Strings/<language>.json: the translations of every t("…") and tn(…, "…", "…") in the app,
// from the website's dictionaries and extra.mjs. Run it after changing text: node ios/scripts/strings.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extra } from './extra.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STRING = '"((?:[^"\\\\]|\\\\.)*)"';

export function usedStrings() {
  const files = readdirSync(`${ROOT}Shelf`, { recursive: true }).filter((f) => f.endsWith('.swift') && !f.endsWith('Strings.swift'));
  const code = files.map((f) => readFileSync(`${ROOT}Shelf/${f}`, 'utf8')).join('\n');
  const found = [
    ...[...code.matchAll(new RegExp(`\\bt\\(${STRING}`, 'g'))].map((m) => m[1]),
    ...[...code.matchAll(new RegExp(`\\btn\\([^"]*${STRING}, ${STRING}\\)`, 'g'))].flatMap((m) => [m[1], m[2]]),
  ];
  return [...new Set(found.map((s) => JSON.parse(`"${s}"`)))].sort();
}

// What the functions the app calls can answer when something can't be done. Without a translation the app says
// only that something went wrong.
export function serverErrors() {
  const swift = readdirSync(`${ROOT}Shelf`, { recursive: true }).filter((f) => f.endsWith('.swift')).map((f) => readFileSync(`${ROOT}Shelf/${f}`, 'utf8')).join('\n');
  const names = [...new Set([...swift.matchAll(/\b(?:call|run|act|ask)\("(\w+)"/g)].map((m) => m[1]))];
  const files = [...names.map((n) => `functions/${n}.ts`), ...['loanLinks', 'reading', 'history', 'deposits'].map((n) => `functions/shared/${n}.ts`)];
  const code = files.map((f) => { try { return readFileSync(`${ROOT}../${f}`, 'utf8'); } catch { return ''; } }).join('\n');
  return [...new Set([...code.matchAll(/error: ("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)].map((m) => m[1].slice(1, -1).replace(/\\(.)/g, '$1')))].sort();
}

// -> { text, missing }: the file as it should be, and what has no translation.
export async function translations(lang) {
  const { messages, serverMessages } = await import(`../../src/i18n/${lang}.js`);
  const words = usedStrings().map((text) => [text, extra[lang]?.[text] ?? messages[text] ?? serverMessages[text]]);
  const errors = serverErrors().map((text) => [text, serverMessages[text]]);
  return { text: `${JSON.stringify(Object.fromEntries([...words, ...errors].filter(([, v]) => v)), null, 2)}\n`, missing: words.filter(([, v]) => typeof v !== 'string').map(([k]) => k) };
}

export const LANGUAGES = Object.keys(extra);
export const fileOf = (lang) => `${ROOT}Shelf/Strings/${lang}.json`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const lang of LANGUAGES) {
    const { text, missing } = await translations(lang);
    writeFileSync(fileOf(lang), text);
    if (missing.length) { console.error(`No ${lang} translation (add it to ios/scripts/extra.mjs):\n  ${missing.join('\n  ')}`); process.exitCode = 1; }
  }
}
