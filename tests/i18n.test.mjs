// Every English string wrapped in t() / tn() / rich() needs a translation in each
// dictionary in src/i18n, with the same {placeholders} and <0>tags</0>. Text that only
// admins see needs Hebrew and may stay English in the other languages. Emails work the
// same way, with their translations in functions/shared/emailHebrew.ts, emailArabic.ts and so on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { messages as emailMessages } from '../server/shared/emailHebrew.js';
import { translator } from '../server/shared/emailText.js';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name)) : /\.(jsx?|ts)$/.test(e.name) ? [join(dir, e.name)] : []);

function usedStrings(root) {
  const used = new Map();
  const add = (node, file) => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) used.set(node.text, file);
    else if (ts.isConditionalExpression(node)) { add(node.whenTrue, file); add(node.whenFalse, file); }
  };
  for (const file of statSync(root).isDirectory() ? files(root) : [root]) {
    if (file.includes('i18n')) continue;
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        // t(…) or kit.t(…)
        const name = node.expression.text ?? node.expression.name?.text;
        if (name === 't' || name === 'rich') add(node.arguments[0], file);
        if (name === 'tn') { add(node.arguments[1], file); add(node.arguments[2], file); }
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JSX));
  }
  return used;
}

const dictionaries = Object.fromEntries(await Promise.all(
  readdirSync('src/i18n').filter((f) => f.endsWith('.js')).map(async (f) => [f.slice(0, -3), await import(`../src/i18n/${f}`)])));
const { he, ...others } = dictionaries;

const missingFrom = (dictionary, used) =>
  [...used].filter(([text]) => !dictionary[text]).map(([text, file]) => `${file}: ${text}`);

const markers = (s) => [...new Set(s.match(/\{\w+\}|<\/?\w+\/?>/g) || [])].sort().join(' ');

test('every string on the site has a Hebrew translation', () => {
  assert.deepEqual(missingFrom(he.messages, usedStrings('src')), []);
});

const ADMIN_ONLY = /pages\/Admin\.|pages\/AgentSim\.|components\/admin\//;
const publicStrings = new Map(files('src').filter((f) => !ADMIN_ONLY.test(f)).flatMap((f) => [...usedStrings(f)]));

for (const [lang, { messages, serverMessages, dateLocale }] of Object.entries(others)) {
  test(`every string on the site is translated: ${lang}`, () => {
    assert.ok(dateLocale, 'the dictionary exports a date-fns dateLocale');
    assert.deepEqual(missingFrom(messages, publicStrings), []);
    assert.deepEqual(Object.keys(he.serverMessages).filter((text) => !serverMessages[text]), [], 'server messages');
  });
}

test('the language menu lists every dictionary', () => {
  const codes = [...readFileSync('src/i18n/index.jsx', 'utf8').matchAll(/\{ code: "(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(codes.sort(), ['en', ...Object.keys(dictionaries)].sort());
});

test('every string in the emails has a Hebrew translation', () => {
  assert.deepEqual(missingFrom(emailMessages, usedStrings('functions')), []);
});

const emailDictionaries = Object.fromEntries(await Promise.all(
  Object.entries({ ar: 'Arabic', de: 'German', es: 'Spanish', fr: 'French', hi: 'Hindi', pt: 'Portuguese', zh: 'Chinese' })
    .map(async ([lang, name]) => [lang, (await import(`../server/shared/email${name}.js`)).messages])));
const publicEmailStrings = new Map(files('functions').filter((f) => !f.endsWith('sendDeweyReport.ts')).flatMap((f) => [...usedStrings(f)]));

for (const [lang, messages] of Object.entries(emailDictionaries)) {
  test(`every string in the emails is translated: ${lang}`, () => {
    assert.deepEqual(missingFrom(messages, publicEmailStrings), []);
  });
}

test('emails pick the right plural form', () => {
  const overdue = (lang, n) => translator(lang).tn(n, 'That\'s {count} day ago', 'That\'s {count} days ago').replace(/[\u2068\u2069]/g, '');
  assert.equal(overdue('ar', 2), 'أي قبل يومين');
  assert.equal(overdue('ar', 5), 'أي قبل 5 أيام');
  assert.equal(overdue('ar', 14), 'أي قبل 14 يومًا');
  assert.equal(overdue('fr', 1), 'C\'était il y a 1 jour');
});

test('translations keep the same placeholders and tags', () => {
  const all = [emailMessages, ...Object.values(emailDictionaries), ...Object.values(dictionaries).flatMap((d) => [d.messages, d.serverMessages])];
  // A singular (or a dual) may spell out the number instead of showing it.
  const strip = (s) => markers(s).replace(/\{count\} ?/, '').trim();
  for (const [en, translation] of all.flatMap((d) => Object.entries(d))) {
    const forms = typeof translation === 'string' ? { other: translation } : translation;
    assert.ok(forms.other, `"other" form: ${en}`);
    for (const form of Object.values(forms)) assert.equal(strip(form), strip(en), en);
  }
});
