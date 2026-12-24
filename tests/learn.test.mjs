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
  assert.equal(events[2].text, 'Emma');
  assert.equal(events[5].text, 'do you ship to Haifa');
});

test('keeps words only when Dewey fell short, without contact details', () => {
  const user = { email: 'Dana@Example.com', lang: 'en' };
  assert.deepEqual(learnRow(user, { kind: 'find_none', text: 'Emma' }), { user_email: 'dana@example.com', kind: 'find_none', lang: 'en', said: 'Emma' });
  for (const kind of ['photo', 'find_free', 'borrow_request', 'error']) assert.equal('said' in learnRow(user, { kind, text: 'secret' }), false, kind);
  assert.equal(scrub('call 054-123-4567 or a@b.co https://x.y/z'), 'call [number] or [email] [link]');
});

test('the weekly report counts people and repeats, and runs only on the server', async () => {
  const { summarize } = await import('../server/functions/sendDeweyReport.js');
  const { INTERNAL_ONLY, CRON_JOBS } = await import('../server/access.js');
  const s = summarize([
    { user_email: 'a', kind: 'find_none', said: 'Emma' }, { user_email: 'b', kind: 'find_none', said: 'emma?' },
    { user_email: 'a', kind: 'find_free' }, { user_email: 'a', kind: 'unclear', said: 'hmm' }, { user_email: 'b', kind: 'added_books' },
  ]);
  assert.deepEqual([s.people, s.searches, s.found, s.lenders], [2, 3, 1, 1]);
  assert.deepEqual(s.missing, [['Emma', 2]]);
  assert.ok(INTERNAL_ONLY.has(CRON_JOBS['dewey-report']));
});
