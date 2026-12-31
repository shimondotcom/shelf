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
    classify: async (t, a, talk, quote) => { c.classified.push(talk); if (c.classify) return { title: '', ...await c.classify(t, a, talk, quote) }; return { intent: c.intent, title: '' }; },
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
  c.now = new Date(NIGHT.getTime() + 25 * 3600000); // the next day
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

test('after hours away he starts fresh, unless they reply to an earlier message', async () => {
  let prompt;
  const llm = { llm: async (q) => { prompt = q.prompt; return 'Hi!'; } };
  const now = Date.now();
  const ask = async (hours, more) => { await converse('good morning to you', { lang: 'en', when: '', now, talk: [{ q: 'octopus facts', a: 'Three hearts.', at: now - hours * 3600000 }], ...more }, llm); return /this is a new conversation/.test(prompt); };
  assert.deepEqual([await ask(5), await ask(0.1), await ask(5, { quote: { q: 'octopus facts' } })], [true, false, false]);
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

test('he picks an earlier question back up', async () => {
  const OCTO = 'What book can I read about octopuses';
  let picks = [];
  const c = chat('recommend', {}, {
    availableBooks: async () => ({ total: 1, books: [{ book_id: 'b', title: 'Emma', author: 'Jane Austen', owner: 'Samantha' }] }), pickBooks: async (m) => { picks.push(m); return []; },
    beyond: async () => (picks.length > 1 ? [{ title: 'Other Minds', author: 'P', why: '' }] : []), askedBefore: async (_u, r) => (r.startsWith('I didn') ? { said: OCTO, kind: 'recommend' } : null),
  });
  let next = {};
  const seen = [];
  const reply = { recommend: { intent: 'recommend' }, again: { intent: 'continue', request: OCTO } };
  c.classify = async (t, _a, talk, quote) => { seen.push({ t, talk, quote }); return t === OCTO ? reply.recommend : next; };
  assert.match(await c.say(OCTO), /^I didn't find/);
  next = reply.again;
  for (const [text, quote, as] of [['And?', { text: 'I didn\'t find a good match among the books you can borrow.', mine: false }, { q: OCTO }], ['Respond to this', { text: OCTO, mine: true }, { q: OCTO }], ['So can you respond pls', null, null]]) {
    seen.length = 0;
    assert.match(await c.say(text, { quote }), /1\. Other Minds/, text);
    assert.deepEqual([seen[0].t, seen[0].quote, seen[1].t], [text, as, OCTO]);
  }
  assert.equal(picks.at(-1), OCTO);
  // After "What were you hoping for?" he does it, too.
  next = { intent: 'complaint' };
  assert.match(await c.say('hmm you keep missing it'), /What were you hoping for/);
  next = reply.again;
  assert.match(await c.say('answer my question'), /1\. Other Minds/);
  // Nothing to go back to: he answers from the conversation, and never loops.
  next = { intent: 'continue', request: '' };
  assert.equal(await c.say('so?'), 'An answer.');
  next = { intent: 'continue', request: 'so?' };
  assert.equal(await c.say('so?'), 'An answer.');
});

test('what the model sees of a conversation never has names or books from his replies', async () => {
  const { transcript } = await import('../server/agent/talk.js');
  const c = chat('recommend', {}, {
    availableBooks: async () => ({ total: 1, books: [{ book_id: 'b', title: 'Emma', author: 'Jane Austen', owner: 'Samantha' }] }), pickBooks: async (_m, b) => [{ book: b[0], why: '' }],
  });
  assert.match(await c.say('something funny please'), /Samantha/);
  c.intent = 'chat';
  await c.say('and what is the capital of Peru');
  const talk = c.state().talk;
  assert.equal(transcript(talk, 'You', NIGHT.getTime()), 'Them: something funny please\nYou: (suggested books their friends can lend)\nThem: and what is the capital of Peru\nYou: An answer.');
  let prompt;
  const llm = async (q) => { prompt = q.prompt; return { intent: 'chat' }; };
  await classifyMessage('and?', { llm, talk, quote: { q: 'something funny please' } });
  assert.match(prompt, /earlier message of theirs[^]*"something funny please"/);
  assert.doesNotMatch(prompt, /Samantha|Emma/);
  await converse('and?', { lang: 'en', when: '', talk, quote: { q: 'x', a: 'An answer.' } }, { llm: async (q) => { prompt = q.prompt; return 'ok'; } });
  assert.match(prompt, /reply to your message "An answer\."/);
});

test('a swiped-on message is read only from this chat', async () => {
  const { parseInbound, quotedMessage } = await import('../server/agent/channels/twilio.js');
  const sid = `SM${'a'.repeat(32)}`;
  const inbound = parseInbound({ From: 'whatsapp:+1', To: 'whatsapp:+2', Body: 'And?', OriginalRepliedMessageSid: sid });
  const real = globalThis.fetch;
  let m;
  globalThis.fetch = async () => new Response(JSON.stringify(m));
  try {
    m = { from: 'whatsapp:+1', to: 'whatsapp:+2', body: 'Hi' };
    assert.deepEqual(await quotedMessage(inbound), { text: 'Hi', mine: true });
    m = { from: 'whatsapp:+2', to: 'whatsapp:+1', body: 'Hello' };
    assert.deepEqual(await quotedMessage(inbound), { text: 'Hello', mine: false });
    m = { from: 'whatsapp:+2', to: 'whatsapp:+9', body: 'secret' };
    assert.equal(await quotedMessage(inbound), null);
    assert.equal(await quotedMessage({ ...inbound, replyTo: '../x' }), null);
  } finally { globalThis.fetch = real; }
});

test('"So?" about an old fact stays on that fact', async () => {
  const { transcript } = await import('../server/agent/talk.js');
  const FACT = 'Right? Octopuses also have blue blood and nine brains.';
  const c = chat('continue', {}, { askedBefore: async (_u, r) => (r === FACT ? { said: "That's so cool", kind: 'chat' } : null) });
  c.classify = async () => ({ intent: 'continue', request: 'Tell me another fun fact' });
  assert.equal(await c.say('So?', { quote: { text: FACT, mine: false } }), 'An answer.');
  assert.deepEqual([c.asked[0].text, c.asked[0].quote], ['So?', { q: "That's so cool", a: FACT }]);
  assert.equal(c.state().talk[0].q, 'So?'); // never words they didn't write
  // A reply that can have names in it isn't shown, even when they swipe on it.
  const f = chat('chat', {}, { askedBefore: async () => ({ said: 'who has Emma', kind: 'find_free' }) });
  await f.say('and?', { quote: { text: 'Sam has Emma. Want me to ask?', mine: false } });
  assert.deepEqual(f.asked[0].quote, { q: 'who has Emma' });
  const at = NIGHT.getTime();
  assert.equal(transcript([{ q: 'a', a: 'b', at }, { q: 'c', a: 'd', at: at + 3 * 3600000 }], 'You', at + 3.2 * 3600000), 'Them: a\nYou: b\n(3 hours later)\nThem: c\nYou: d');
});

test('a list has as many as they asked for, and says so when there are more', async () => {
  let prompt;
  const ten = Array.from({ length: 10 }, (_, i) => `• Book ${i + 1} by Ann Lee, a quiet novel about a lighthouse and the people in it`).join('\n');
  const answer = await converse('the ten best sellers right now', { lang: 'en', when: '' }, { llm: async (q) => { prompt = q.prompt; return ten; } });
  assert.match(prompt, /as many as they asked for, ten at most[^]*its last line says so[^]*how to get the rest/);
  assert.equal(answer, ten); // nothing is cut off
});
