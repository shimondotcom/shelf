import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { e164, newPhoneEmail, isWhatsApp, isPhoneOnlyEmail } = await import('../server/agent/identity.js');
const { phoneKey } = await import('../server/agent/deps.js');

test('phone helpers', () => {
  assert.equal(e164('whatsapp:+972 54-123-4567'), '+972541234567');
  // members can see owner emails, so the placeholder must not hold the number
  assert.match(newPhoneEmail(), /^wa-[0-9a-f]{16}@phone\.shelf\.is$/);
  assert.ok(isPhoneOnlyEmail(newPhoneEmail()));
  assert.ok(isWhatsApp('whatsapp:+1555'));
  assert.ok(!isWhatsApp('+1555'));
  assert.ok(isPhoneOnlyEmail('972541234567@phone.shelf.is'));
  // an Israeli number typed locally on the profile matches the WhatsApp sender
  assert.equal(phoneKey('054-123-4567'), phoneKey('whatsapp:+972541234567'));
});
