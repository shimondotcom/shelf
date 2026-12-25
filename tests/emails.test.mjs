import test from 'node:test';
import assert from 'node:assert/strict';
import { details, firstName, greeting, stars } from '../server/shared/emailLayout.js';
import { translator } from '../server/shared/emailText.js';

test('greetings use a first name, and never an email address', () => {
  assert.equal(firstName('Noa Levi '), 'Noa');
  assert.equal(firstName('Dr. Levi'), 'Dr. Levi');
  assert.equal(firstName('noa@example.com'), '');
  assert.equal(firstName(null), '');
  assert.match(greeting('noa@example.com'), /Hi there,/);
});

test('a Hebrew prefix keeps its hyphen before a bold Latin name', () => {
  const { t } = translator('he');
  const plain = (name) => t('Borrowed by <strong>{borrowerName}</strong>', { borrowerName: name }).replace(/[\u2068\u2069]|<[^>]+>/g, '');
  assert.match(plain('Sam'), /ל-Sam$/);
  assert.match(plain('נועה'), /לנועה$/);
});

test('missing stars are outlines, so dark mode does not fill them in', () => {
  assert.match(stars(4), /★★★★☆/);
});

test('label and value keep their gap in either direction', () => {
  assert.doesNotMatch(details([['People', '2']]), /6px 12px 6px 0/);
});
