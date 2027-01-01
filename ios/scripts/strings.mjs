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

// -> { text, missing }: the file as it should be, and what has no translation.
export async function translations(lang) {
  const { messages, serverMessages } = await import(`../../src/i18n/${lang}.js`);
  const words = usedStrings().map((text) => [text, extra[lang]?.[text] ?? messages[text] ?? serverMessages[text]]);
  return { text: `${JSON.stringify(Object.fromEntries(words.filter(([, v]) => v)), null, 2)}\n`, missing: words.filter(([, v]) => typeof v !== 'string').map(([k]) => k) };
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
