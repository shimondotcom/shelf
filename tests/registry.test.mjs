// Functions are loaded on their first call, so a broken one wouldn't show until then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

const { handlers } = await import('../server/registry.js');
const dir = new URL('../server/functions/', import.meta.url);

test('every function is registered and loads', async () => {
  for (const file of readdirSync(dir)) {
    assert.equal(typeof handlers[file.replace(/\.js$/, '')], 'function', file);
    assert.equal(typeof (await import(new URL(file, dir))).default, 'function', file);
  }
});
