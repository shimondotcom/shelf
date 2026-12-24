import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

await import('../server/client.js');
const { stillOnShelf } = await import('../server/functions/sendWeeklyDigest.js');

const ev = (payload) => ({ event_type: 'new_book_added', payload });

test('digest drops new-book events whose book was deleted or taken off offer', () => {
  const liveIds = new Set(['b1']);
  const liveTitles = new Set(['sir@shimon.com|State Makers']);
  assert.ok(stillOnShelf(ev({ book_id: 'b1' }), liveIds, liveTitles));
  assert.ok(!stillOnShelf(ev({ book_id: 'gone' }), liveIds, liveTitles));
  // Older events without a book_id are matched by owner and title.
  assert.ok(stillOnShelf(ev({ sender_email: 'SIR@shimon.com', title: 'State Makers' }), liveIds, liveTitles));
  assert.ok(!stillOnShelf(ev({ sender_email: 'sir@shimon.com', title: 'The Garden of Peace' }), liveIds, liveTitles));
  // Other event types are kept as they are.
  assert.ok(stillOnShelf({ event_type: 'something_else', payload: {} }, liveIds, liveTitles));
});
