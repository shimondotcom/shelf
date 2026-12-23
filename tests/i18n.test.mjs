// Every English string wrapped in t() / tn() / rich() needs a Hebrew translation
// in src/i18n/he.js, with the same {placeholders} and <0>tags</0>. Emails work the same
// way, with their Hebrew in functions/shared/emailHebrew.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { messages, serverMessages } from '../src/i18n/he.js';
import { messages as emailMessages } from '../server/shared/emailHebrew.js';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name)) : /\.(jsx?|ts)$/.test(e.name) ? [join(dir, e.name)] : []);

function usedStrings(root) {
  const used = new Map();
  const add = (node, file) => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) used.set(node.text, file);
    else if (ts.isConditionalExpression(node)) { add(node.whenTrue, file); add(node.whenFalse, file); }
  };
  for (const file of files(root)) {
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

const missingFrom = (dictionary, root) =>
  [...usedStrings(root)].filter(([text]) => !dictionary[text]).map(([text, file]) => `${file}: ${text}`);

const markers = (s) => [...new Set(s.match(/\{\w+\}|<\/?\w+\/?>/g) || [])].sort().join(' ');

test('every string on the site has a Hebrew translation', () => {
  assert.deepEqual(missingFrom(messages, 'src'), []);
});

test('every string in the emails has a Hebrew translation', () => {
  assert.deepEqual(missingFrom(emailMessages, 'functions'), []);
});

test('translations keep the same placeholders and tags', () => {
  for (const [en, he] of Object.entries({ ...messages, ...serverMessages, ...emailMessages })) {
    // A singular may spell out "one" instead of showing the number.
    const strip = (s) => markers(s).replace(/\{count\} ?/, '').trim();
    assert.equal(strip(he), strip(en), en);
  }
});
