// Every English string wrapped in t() / tn() / rich() needs a Hebrew translation
// in src/i18n/he.js, with the same {placeholders} and <0>tags</0>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { messages, serverMessages } from '../src/i18n/he.js';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name)) : /\.jsx?$/.test(e.name) ? [join(dir, e.name)] : []);

export function usedStrings() {
  const used = new Map();
  const add = (node, file) => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) used.set(node.text, file);
    else if (ts.isConditionalExpression(node)) { add(node.whenTrue, file); add(node.whenFalse, file); }
  };
  for (const file of files('src')) {
    if (file.includes('i18n')) continue;
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        if (name === 't' || name === 'rich') add(node.arguments[0], file);
        if (name === 'tn') { add(node.arguments[1], file); add(node.arguments[2], file); }
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX));
  }
  return used;
}

const markers = (s) => [...new Set(s.match(/\{\w+\}|<\/?\d+\/?>/g) || [])].sort().join(' ');

test('every string on the site has a Hebrew translation', () => {
  const missing = [...usedStrings()].filter(([text]) => !messages[text]).map(([text, file]) => `${file}: ${text}`);
  assert.deepEqual(missing, []);
});

test('translations keep the same placeholders and tags', () => {
  for (const [en, he] of Object.entries({ ...messages, ...serverMessages })) {
    // A singular may spell out "one" instead of showing the number.
    const strip = (s) => markers(s).replace(/\{count\} ?/, '').trim();
    assert.equal(strip(he), strip(en), en);
  }
});
