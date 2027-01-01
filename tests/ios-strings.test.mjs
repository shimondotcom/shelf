// The iPhone app's text: every string translated, and its files up to date (ios/scripts/strings.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileOf, LANGUAGES, translations, usedStrings } from '../ios/scripts/strings.mjs';

test('the app has text', () => assert.ok(usedStrings().length > 50));

for (const lang of LANGUAGES) {
  test(`every string in the iPhone app is translated, and its file is up to date: ${lang}`, async () => {
    const { text, missing } = await translations(lang);
    assert.deepEqual(missing, []);
    assert.equal(readFileSync(fileOf(lang), 'utf8'), text, 'run: node ios/scripts/strings.mjs');
  });
}
