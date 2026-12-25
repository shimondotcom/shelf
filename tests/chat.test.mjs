// Everyday questions and small talk (server/agent/chat.js).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env
const { handleMessage } = await import('../server/agent/conversation.js');
const { DAILY_CHATS, converse, whenIsIt } = await import('../server/agent/chat.js');
const { classifyMessage } = await import('../server/agent/interpret.js');

const NIGHT = new Date('2026-12-24T22:59:00Z'); // already Friday in Israel
function chat(intent = 'chat', state = {}, extra = {}) {
  const c = { intent, asked: [], classified: [], kinds: [], searched: [], now: NIGHT, answer: 'An answer.', state: () => state };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => c.kinds.push(e.kind),
    now: () => c.now,
    classify: async (t, _a, talk) => { c.classified.push(talk); return { intent: c.intent, title: '' }; },
    converse: async (text, about) => { c.asked.push({ text, ...about }); return c.answer; },
    findBooks: async (_u, q) => { c.searched.push(q.title); return { mine: [], elsewhere: 0 }; },
    ...extra,
  };
  c.say = async (text, more = {}) => (await handleMessage({ user: { id: 'u', email: 'd@x.com', full_name: 'Dana Levi', phone_number: '+972541234567' }, text, ...more }, deps)).replies[0];
  return c;
}

test('he answers with the day where they live, and follows the conversation', async () => {
  const c = chat();
  assert.equal(await c.say('what day is today'), 'An answer.');
  assert.match(c.asked[0].when, /Friday,? 25 December 2026.*00:59.*Asia\/Jerusalem/);
  assert.deepEqual(c.asked[0].talk, []);
  await c.say('and tomorrow?');
  assert.deepEqual([c.asked[1].talk[0].q, c.asked[1].talk[0].a], ['what day is today', 'An answer.']);
  assert.doesNotMatch(JSON.stringify(c.asked), /Dana|Levi/);
  assert.deepEqual(c.kinds, ['chat', 'chat']);
  c.now = new Date(NIGHT.getTime() + 2 * 3600000); // the small talk is over
  await c.say('what is the weather like');
  assert.deepEqual(c.asked[2].talk, []);
});

test('an unclear time zone is said to be unclear', () => {
  assert.match(whenIsIt({ phone_number: '+12125550100' }, NIGHT), /isn't known for sure.*New_York/);
});

test('one word is enough, and nonsense still gets the plain help', async () => {
  const c = chat('other');
  assert.equal(await c.say('weather?'), 'An answer.');
  c.answer = null;
  assert.match(await c.say('blorp fizzle wump'), /^Sorry, I didn't follow/);
});

test('a question is not a title, but a title that sounds like one still is', async () => {
  const c = chat('chat', { awaiting_title: true });
  assert.equal(await c.say('what day is today'), 'An answer.');
  assert.deepEqual(c.searched, []);
  const t = chat('other', { awaiting_title: true });
  await t.say('Who Moved My Cheese');
  assert.deepEqual(t.searched, ['Who Moved My Cheese']);
});

test('what they were reading still stands, and there is a daily limit', async () => {
  const c = chat('chat', { reading: { id: 'r' }, chats: { day: '2026-12-24', n: DAILY_CHATS - 1 } });
  await c.say('how are you today');
  assert.deepEqual(c.state().reading, { id: 'r' });
  assert.match(await c.say('and how was yesterday'), /Ask me more tomorrow/);
  assert.equal(c.asked.length, 1);
});

test('the answer is plain text without links, and the model knows the rules', async () => {
  let prompt;
  const llm = (text) => ({ llm: async (q) => { prompt = q.prompt; return text; } });
  const about = { lang: 'he', when: 'It is Friday.', talk: [{ q: 'hi', a: 'hello' }] };
  assert.equal(await converse('x', about, llm('**Dune** is out ([NYT](https://nyt.com/x)). See https://a.b/c')), '*Dune* is out (NYT). See');
  assert.match(prompt, /It is Friday\.[^]*Them: hi\nYou: hello[^]*In Hebrew/);
  assert.equal(await converse('x', about, llm('UNCLEAR.')), null);
  await classifyMessage('and tomorrow?', { talk: about.talk, llm: async (q) => { prompt = q.prompt; return {}; } });
  assert.match(prompt, /Them: hi\nDewey: hello/);
});

test('"who has that?" after talking about a book is that book', async () => {
  const { askedFor } = await import('../server/agent/find.js');
  for (const t of ['who has that?', 'who has it', 'does anyone have this one?', 'who has the first one?']) assert.equal(askedFor(t), null, t);
  assert.equal(askedFor('who has It?').title, 'It');
  assert.equal(askedFor('who has That Summer?').title, 'That Summer');
  const c = chat();
  await c.say('is Piranesi any good?');
  c.intent = 'find_book'; // no title: he asks which
  assert.equal(await c.say('who has that?'), 'An answer.');
  assert.deepEqual([c.searched, c.classified[1][0].q], [[], 'is Piranesi any good?']);
});

test('when no friend has a book that fits, he names some from the web with Amazon links', async () => {
  const { amazonLink, inCatalogue, searchBeyond } = await import('../server/agent/beyond.js');
  const wishes = [];
  const c = chat('recommend', {}, {
    availableBooks: async () => ({ total: 1, books: [{ book_id: 'b', title: 'Emma', author: 'Jane Austen', owner: 'Sam' }] }),
    pickBooks: async () => [],
    wishes: async () => wishes, addWish: async (_u, w) => { wishes.push(w); },
    beyond: async (_u, text, talk) => { c.further = { text, talk }; return c.none ? [] : [{ title: 'The Soul of an Octopus: A Surprising Exploration', author: 'Sy Montgomery', why: 'Life with octopuses' }, { title: 'Other Minds', author: 'Peter Godfrey-Smith', why: '' }]; },
  });
  const reply = await c.say('What book can I read to learn about octopuses');
  assert.equal(reply, `Nobody you know has a good match yet, but these are worth a look:

1. The Soul of an Octopus by Sy Montgomery: Life with octopuses
https://www.amazon.com/s?k=The+Soul+of+an+Octopus+Sy+Montgomery&i=stripbooks

2. Other Minds by Peter Godfrey-Smith
https://www.amazon.com/s?k=Other+Minds+Peter+Godfrey+Smith&i=stripbooks

Reply with a number and I'll tell you when someone you know has it.`);
  assert.equal(await c.say('2'), "✓ I'll tell you when someone you know has Other Minds.");
  assert.deepEqual(wishes, [{ title: 'Other Minds', author: 'Peter Godfrey-Smith' }]);
  assert.match(c.state().talk[0].a, /2\. Other Minds/); // "who wrote the second one?"
  c.none = true;
  assert.match(await c.say('something about left-handed snails'), /^I didn't find a good match/);
  assert.equal(c.further.talk.length, 1);

  const found = await searchBeyond('octopuses', { lang: 'en' }, { llm: async () => 'title | author | why\n1. **Other Minds** | Peter Godfrey-Smith | Smart, 4.0 on Goodreads https://x.y\nHope this helps!' });
  assert.deepEqual(found, [{ title: 'Other Minds', author: 'Peter Godfrey-Smith', why: 'Smart, 4.0 on Goodreads' }]);
  const two = [{ title: 'Other Minds' }, { title: 'Made Up' }];
  assert.deepEqual(await inCatalogue(two, async () => [{ title: 'X', matches: [{ title: 'Other Minds: The Octopus' }] }, { title: 'Made in China' }]), [two[0]]);
  assert.equal((await inCatalogue(two, async () => [{ found: false }, { found: false }])).length, 2);
  assert.match(amazonLink("L'été", 'A & B'), /k=L%27%C3%A9t%C3%A9\+A\+B&/);
  assert.equal(await converse('where can I buy it?', { lang: 'en', when: '' }, { llm: async () => 'Here you go:\n[[Other Minds | Peter Godfrey-Smith]]' }), 'Here you go:\nhttps://www.amazon.com/s?k=Other+Minds+Peter+Godfrey+Smith&i=stripbooks');
});

test('adult content is not in his library, and he never searches for it', async () => {
  const { isAdult } = await import('../server/agent/persona.js');
  const no = /^That's not something you'll find in my library/;
  const c = chat('recommend');
  for (const t of ['who has porn?', 'any erotica to borrow', 'יש לך פורנו']) assert.match(await c.say(t), t.startsWith('יש') ? /בספרייה שלי/ : no, t);
  assert.deepEqual([c.searched, c.asked, c.classified], [[], [], []]);
  assert.deepEqual([...new Set(c.kinds)], ['adult']);
  const m = chat('adult');
  assert.match(await m.say('something really dirty please'), no);
  assert.match(await converse('x y', { lang: 'en', when: '' }, { llm: async ({ prompt }) => { assert.match(prompt, /inside voices[\s\S]*PG-13/); return 'NOT_HERE.'; } }), no);
  for (const t of ['Popcorn', 'a romance novel', 'Middlesex', 'heroic tales']) assert.ok(!isAdult(t), t);
});
