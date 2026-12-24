import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

await import('../server/client.js');
const { lateEmailDue } = await import('../server/functions/sendLateReminders.js');
const { CLAIM_AFTER_DAYS } = await import('../server/shared/deposits.js');

test('late books are emailed about every 3 days, not daily', () => {
  const days = Array.from({ length: 21 }, (_, i) => i - 3).filter(lateEmailDue);
  assert.deepEqual(days, [5, 8, 11, 14, 17]);
  assert.ok(lateEmailDue(CLAIM_AFTER_DAYS));
});
