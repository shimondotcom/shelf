// "That's wrong": Dewey says sorry, asks once, and the chat is marked to be read first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { complains } from '../server/agent/feedback.js';

function chat(intent = {}, state = {}) {
  const kinds = [];
  const c = { next: intent, kinds, state: () => state };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => kinds.push(e.kind),
    classify: async () => ({ intent: 'other', topic: '', title: '', author: '', page: 0, pages: 0, percent: 0, ...c.next }),
    findBooks: async (_u, q) => ({ mine: [{ book_id: 'b', title: q.title, owner: 'Sam', source: 'friend', status: 'available' }], elsewhere: 0 }),
    reading: async () => ({ reading: [{ id: 'r', title: 'Dune', page: 10, pages: 400, percent: 3 }], streak: 1 }),
    saveReading: async (_u, a) => ({ item: { id: 'r', title: 'Dune', page: a.page, pages: 400, percent: 25 }, gained: 5 }),
  };
  c.say = async (text) => (await handleMessage({ user: { id: 'u', email: 'd@x.com' }, text }, deps)).replies;
  return c;
}
const SORRY = 'Sorry about that. What did you expect me to do?';
const NOTED = "Thanks for telling me. I've noted it, so I can do better.";

test('which messages are complaints', () => {
  for (const t of ["that's wrong", 'That’s wrong!', "that's not what I meant", 'wrong', 'not helpful', 'No, that is not right', "this isn't what I asked for", 'you misunderstood me', "that didn't help", 'you got it wrong', '👎', 'זה לא נכון', 'לא עזר', 'טעית']) assert.ok(complains(t), t);
  for (const t of ['no', 'The Wrong Man', 'who has Wrong Place Wrong Time', 'wrong book, it is Dune', 'thanks', '2 is wrong', 'לא', '']) assert.ok(!complains(t), t);
});

test('he asks once, then notes what they say', async () => {
  const c = chat();
  assert.deepEqual(await c.say("that's wrong"), [SORRY]);
  assert.deepEqual(await c.say('you should have cheered me on'), [NOTED]);
  assert.deepEqual(c.kinds, ['complaint', 'expected']);
  assert.match((await c.say('blorp fizzle wump'))[0], /^Sorry, I didn't follow/); // only the next message counts
  await c.say('not helpful');
  assert.deepEqual(await c.say('still wrong'), [NOTED]); // never asks twice in a row
  await c.say('not helpful');
  assert.notEqual((await c.say('never mind'))[0], NOTED);
});

test('what they wanted is done when he can', async () => {
  const c = chat();
  await c.say("that's wrong");
  assert.match((await c.say('who has Emma?'))[0], /Sam has Emma/);
  assert.equal(c.kinds[1], 'find_free');
});

test('the model reads other ways to say it', async () => {
  const c = chat({ intent: 'complaint' });
  assert.deepEqual(await c.say('hmm you keep getting this mixed up'), [SORRY]);
  c.next = { intent: 'suggestion' };
  assert.deepEqual(await c.say('it would be nicer if you wrote shorter'), [NOTED]);
  assert.deepEqual(c.kinds, ['complaint', 'expected']);
});

test('a complaint is not a title, and the page still counts after it', async () => {
  assert.deepEqual(await chat({}, { awaiting_title: true }).say('not helpful'), [SORRY]);
  assert.deepEqual(await chat({}, { reading: { ask: 'title', asked: { kind: 'reading' } } }).say("that's wrong"), [SORRY]);
  assert.deepEqual(await chat({}, { lang: 'he' }).say("that's wrong"), [SORRY]); // in the language of the complaint
  const c = chat({}, { reading: { id: 'r' } });
  await c.say("that's wrong");
  assert.match((await c.say('100'))[0], /page 100 of 400/);
});

test('good news ends on a happy note, in every language', async () => {
  const { warm } = await import('../server/agent/cheer.js');
  for (const lang of ['en', 'he', 'ar', 'es', 'fr', 'de', 'hi', 'pt', 'zh']) {
    const line = warm(lang, '✓', 'got_back');
    assert.match(line, /^✓ .+ 📖$/u);
    if (lang !== 'en') assert.doesNotMatch(line, /Welcome home/);
  }
  assert.notEqual(warm('en', '✓', 'added', 'Dune'), warm('en', '✓', 'added', 'Piranesi'));
});
