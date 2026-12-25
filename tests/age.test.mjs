// Shelf is for people 18 and over: what Dewey does when someone says they're younger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { saysAdult, saysUnderage } from '../server/agent/age.js';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env

function chat(intent = 'other', state = {}) {
  const c = { saved: [], classified: 0, state: () => state };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    record: async (_u, e) => c.saved.push(e),
    classify: async () => { c.classified++; return { intent, topic: '', title: '', author: '', written_in: '', page: 0, pages: 0, percent: 0 }; },
    identify: async () => { throw new Error('read a photo'); },
  };
  c.say = async (text, more = {}) => handleMessage({ user: { id: 'u', email: 'd@x.com' }, text, ...more }, deps);
  return c;
}
const NO = /^Shelf is for people 18 and over, so I can't help you myself\. Ask your parent/;

test('which messages say someone is under 18', () => {
  for (const t of ["I'm 9 years old", 'hi dewey, I am 12 years old and I love dragons', 'im 11 yo', "I'm 13", 'I’m a kid', 'אני בן 9', 'היי אני בת 12 ואני אוהבת ספרים']) assert.ok(saysUnderage(t), t);
  for (const t of ["I'm 40 years old", "I'm 18", "I'm 12 pages in", 'my son is 9 years old', 'when I was 12 years old I loved it', 'a book for a 9 year old', "I'm on page 12", "I'm 2", 'אני בן 40', 'Nine Years Old', '9', '']) assert.ok(!saysUnderage(t), t);
  assert.ok(!saysUnderage("I'm 12", { inBook: true })); // a page
  for (const t of ["I'm 40", "No I'm an adult", 'לא, אני מבוגר', "I'm an adult", 'No, my son is 9', 'אני בן 35', 'tengo 30 años', '我是成年人', 'Ich bin erwachsen']) assert.ok(saysAdult(t), t);
  for (const t of ["I'm not an adult", "I'm 12", 'please', 'page 40', "I'm on page 40", 'לא מבוגר', '未成年', "I'm 9 and I can read 200 pages"]) assert.ok(!saysAdult(t), t);
});

test('a child is asked to get a parent, and nothing they write or send is kept', async () => {
  const c = chat();
  const first = await c.say("hi, I'm 9 years old and I like dragons");
  assert.match(first.replies[0], NO);
  assert.ok(first.underage);
  assert.match((await c.say('please, who has Matilda?')).replies[0], NO);
  assert.match((await c.say('', { images: [{ data: 'x' }] })).replies[0], NO);
  assert.deepEqual(c.saved, [{ kind: 'underage' }]); // no words, and only once
  assert.equal(c.classified, 0);
  assert.doesNotMatch(JSON.stringify(c.state()), /dragons|Matilda/);
});

test('an adult taken for a child can say so', async () => {
  const c = chat('underage');
  const { replies, underage } = await c.say('all the other children in my class have read it already');
  assert.match(replies[0], NO);
  assert.ok(underage);
  assert.deepEqual(c.saved, [{ kind: 'underage' }]);
  assert.deepEqual((await c.say("No, I'm 40")).replies, ['Sorry, I misunderstood. How can I help?']);
  assert.ok(!c.state().underage);
});
