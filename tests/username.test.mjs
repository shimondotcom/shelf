import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignUsername } from '../server/shared/username.js';

// Like the database: refuses a username someone already has.
const saver = (taken) => async (username) => {
  if (taken.includes(username)) throw Object.assign(new Error('duplicate key'), { data: { code: '23505' } });
};

test('a username comes from the name, and gets extra characters when taken', async () => {
  assert.equal(await assignUsername({ full_name: 'Dana Levi', email: 'd@example.com' }, saver([])), 'danalevi');
  assert.match(await assignUsername({ full_name: 'Dana Levi', email: 'd@example.com' }, saver(['danalevi'])), /^danalevi[a-z0-9]+$/);
});

test('a phone number never ends up in a username', async () => {
  assert.equal(await assignUsername({ email: '972541234567@phone.shelf.is' }, saver([])), 'reader');
});

test('an existing username stays, and other errors are not retried', async () => {
  assert.equal(await assignUsername({ username: 'dana' }, () => assert.fail('should not save')), 'dana');
  let tries = 0;
  await assert.rejects(assignUsername({ full_name: 'Dana' }, async () => { tries++; throw new Error('offline'); }));
  assert.equal(tries, 1);
});
