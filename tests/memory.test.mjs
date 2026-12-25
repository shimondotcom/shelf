// Dewey remembers every chat with someone, and forgets them when asked (server/agent/memory.js).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env
const { handleMessage } = await import('../server/agent/conversation.js');
const { choose, recall } = await import('../server/agent/memory.js');
const { converse } = await import('../server/agent/chat.js');

const day = (n) => new Date(Date.UTC(2026, 11, 25) - n * 86400000).toISOString();
const small = (n) => ({ kind: 'chat', said: `question number ${n}`, reply: `answer ${n}`, created_date: day(n) });

test('he recalls the latest chats, and old ones about the same thing', async () => {
  const old = { kind: 'chat', said: 'Tell me about octopuses', reply: 'They have three hearts.', created_date: day(900) };
  const rows = [...Array.from({ length: 200 }, (_, i) => small(i + 1)), old];
  const picked = choose(rows, 'what did you say about the octopus?');
  assert.equal(picked[0], old);
  assert.equal(picked.at(-1), rows[0]); // oldest first
  assert.ok(picked.length < 50);
  assert.ok(!choose(rows, 'hello there').includes(old));
});

test('names and books from his other replies are never recalled', async () => {
  const text = await recall({}, 'x', { history: async () => [
    { kind: 'find_free', said: 'who has Emma', reply: 'Samantha has Emma.', created_date: day(2) },
    { kind: 'lend', said: 'I gave Dana the book', reply: 'Mark it as lent to Dana?', created_date: day(3) },
    { kind: 'chat', said: 'I love the sea', reply: 'Me too.', created_date: day(4) },
    { kind: 'chat', said: 'just now', reply: 'Yes.', created_date: day(0) },
  ] }, { talk: [{ q: 'just now', a: 'Yes.', at: Date.parse(day(0)) }] }, new Date(day(0)));
  assert.equal(text, '[2026-12-21] Them: I love the sea | Dewey: Me too.\n[2026-12-23] Them: who has Emma');
  assert.equal(await recall({}, 'x', { history: async () => { throw new Error('down'); } }, {}), '');
  let prompt;
  await converse('hi', { lang: 'en', when: '', memory: text }, { llm: async (q) => { prompt = q.prompt; return 'ok'; } });
  assert.match(prompt, /I love the sea[^]*Never put anything personal from it in a web search/);
});

test('he forgets only after a yes given right away', async () => {
  let state = { talk: [{ q: 'a', a: 'b', at: Date.now() }] };
  let intent = 'forget_chats';
  let forgotten = 0;
  const kinds = [];
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => kinds.push(e.kind),
    classify: async () => ({ intent, title: '' }), converse: async () => 'An answer.', forgetChats: async () => { forgotten++; },
  };
  const say = async (text) => (await handleMessage({ user: { id: 'u', email: 'd@x.com' }, text }, deps)).replies[0];
  const ASK = /^Want me to forget all our chats\?/;
  assert.match(await say('please forget our chats'), ASK);
  assert.equal(await say('no'), '👍');
  assert.match(await say('forget everything about me'), ASK);
  intent = 'chat';
  await say('what day is it today');
  await say('yes'); // too late to be the answer
  assert.equal(forgotten, 0);
  intent = 'forget_chats';
  await say('forget our chats now');
  assert.equal(await say('yes'), "✓ Done, I've forgotten all our chats.");
  assert.deepEqual([forgotten, state.talk], [1, []]);
  assert.ok(!kinds.includes('forgot'));
});
