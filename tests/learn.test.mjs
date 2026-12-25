import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { learnRow, scrub } from '../server/agent/learn.js';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';

test('notes what each message led to', async () => {
  let state = {};
  const events = [];
  const deps = {
    loadState: async () => structuredClone(state),
    saveState: async (_u, s) => { state = s; },
    shelfUrl: () => 'https://shelf.is/shelf/dana',
    findBooks: async (_u, q) => ({ mine: q.title === 'Piranesi' ? [{ book_id: 'b1', title: 'Piranesi', owner: 'Sam', source: 'friend', status: 'available' }] : [], elsewhere: 0 }),
    requestBorrow: async () => {},
    classify: async () => ({ intent: 'other' }),
    identify: async () => ({ books: [{ title: 'Dune', author: 'Frank Herbert', confidence: 'high' }], unreadable_count: 0 }),
    lookup: async (qs) => qs.map((q) => ({ found: true, ...q })),
    addBooks: async (_u, b) => ({ added: b, failed: [] }),
    record: async (_u, e) => { events.push(e); },
  };
  const user = { id: 'u1', email: 'dana@example.com' };
  const say = (text, more) => handleMessage({ user, text, ...more }, deps);
  await say('hi', { isNew: true });
  await say('Lend my books', { payload: 'dewey:lend' });
  await say('who has Emma');
  await say('who has Piranesi');
  await say('yes');
  await say('do you ship to Haifa');
  await say('help');
  await say('', { images: [{ data: 'x' }] });
  assert.deepEqual(events.map((e) => e.kind), ['hello', 'lend', 'find_none', 'find_free', 'borrow_request', 'unclear', 'help', 'photo', 'added_books']);
  assert.equal(events[2].wanted, 'Emma');
  assert.equal(events[2].text, 'who has Emma');
  assert.match(learnRow(user, events[2]).reply, /None of your friends/);
  assert.match(learnRow(user, events[7]).said, /^\[photo\]/);
  assert.equal(events[5].text, 'do you ship to Haifa');
});

test('keeps both sides, without contact details, links or codes', () => {
  const user = { email: 'Dana@Example.com', lang: 'en' };
  assert.deepEqual(
    learnRow(user, { kind: 'link', text: 'link', replies: ['Here: https://shelf.is/auth/link?token_hash=abc', { text: 'Which?', image: 'https://x.y/z.jpg' }] }),
    { user_email: 'dana@example.com', kind: 'link', lang: 'en', said: 'link', reply: 'Here: [link]\n[picture] Which?' },
  );
  assert.equal(learnRow(user, { kind: 'photo', text: 'my shelf', photos: 2 }).said, '[2 photos] my shelf');
  assert.equal(learnRow(user, { kind: 'chat', text: 'who has Dune', voice: true }).said, '[voice note] who has Dune');
  assert.deepEqual(learnRow(user, { kind: 'added_books' }), { user_email: 'dana@example.com', kind: 'added_books', lang: 'en' });
  assert.equal(scrub('call 054-123-4567 or a@b.co https://x.y/z'), 'call [number] or [email] [link]');
  assert.equal(scrub('Join K7QP2MX4'), 'Join [code]');
  assert.equal(scrub('SHELF-AB12CD'), '[code]');
  assert.equal(scrub('tap wa.me/16206478408?text=Join%20K7QP2MX4'), 'tap [link]');
});

test('the weekly report counts people and repeats, and runs only on the server', async () => {
  const { summarize } = await import('../server/functions/sendDeweyReport.js');
  const { INTERNAL_ONLY, CRON_JOBS } = await import('../server/access.js');
  const s = summarize([
    { user_email: 'a', kind: 'find_none', said: 'who has Emma', wanted: 'Emma' }, { user_email: 'b', kind: 'find_none', said: 'emma?' },
    { user_email: 'a', kind: 'find_free' }, { user_email: 'a', kind: 'unclear', said: 'hmm' }, { user_email: 'b', kind: 'added_books' },
  ]);
  assert.deepEqual([s.people, s.searches, s.found, s.lenders], [2, 3, 1, 1]);
  assert.deepEqual(s.missing, [['Emma', 2]]);
  assert.deepEqual(summarize([{ kind: 'complaint', said: "that's wrong" }, { kind: 'expected', said: 'cheer me on' }]).feedback, [["that's wrong", 1], ['cheer me on', 1]]);
  assert.ok(INTERNAL_ONLY.has(CRON_JOBS['dewey-report']));
});
