// "That's wrong": Dewey says sorry, asks once, and the chat is marked to be read first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { changesSubject, complains } from '../server/agent/feedback.js';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env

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
const SORRY = 'Sorry about that! What were you hoping for?';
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

test('something else than the book he brought up is no complaint', async () => {
  const c = chat();
  c.next = { intent: 'complaint' };
  await c.say('page 100');
  assert.deepEqual(await c.say("Good but I’m not asking about that"), ['Glad to hear it! What can I help you with?']);
  await c.say('page 100');
  assert.deepEqual(await c.say("that's not what I'm asking about"), ['No problem! What can I help you with?']);
  c.next = { intent: 'new_subject' };
  assert.deepEqual(await c.say('let us leave the book for now'), ['No problem! What can I help you with?']);
  for (const t of ["I'm not asking about that", 'I want to ask you something else', 'טוב, אבל לא על זה']) assert.ok(changesSubject(t), t);
  for (const t of ["I'm not asking about that, who has Emma?", 'who has Something Else?', "that's not what I asked for"]) assert.ok(!changesSubject(t), t);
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

test('asked for something he cannot do: he says so, passes it on and names the closest thing', async () => {
  const { handleIdea, readIdea } = await import('../server/agent/ideas.js');
  const events = [];
  let state = { reading: { id: 'r' } };
  let answer = { type: 'cannot', reply: 'Text "what am I reading?" to see your pages.', idea: 'Weekly summary of pages read', names: ['Dana'] };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => events.push(e),
    classify: async () => ({ intent: 'suggestion' }), ideas: async () => ['Weekly summary of pages read'],
    readIdea: async (_t, _l, known) => { assert.equal(known.length, 1); if (answer instanceof Error) throw answer; return answer; },
    explain: async () => null,
  };
  const say = async (text) => (await handleMessage({ user: { id: 'u', email: 'd@x.com' }, text }, deps)).replies;
  assert.deepEqual(await say('please send me and Dana a weekly summary of our reading'),
    ['I can\'t do that yet, but I\'m passing your idea on. Text "what am I reading?" to see your pages.']);
  assert.deepEqual([events[0].kind, events[0].wanted, events[0].text], ['suggestion', 'Weekly summary of pages read', 'please send me and [name] a weekly summary of our reading']);
  assert.deepEqual(state.reading, { id: 'r' }); // a bare page still counts after it
  answer = { type: 'idea', reply: '', idea: 'Shorter replies', names: [] };
  assert.deepEqual(await say('it would be nicer if you wrote shorter'), ["Thanks for the idea! I'm passing it on."]);
  answer = { type: 'can', reply: 'Send me a photo of the backs.', idea: '', names: [] };
  assert.deepEqual(await say('you should let me add many books at once'), ['Send me a photo of the backs.']);
  assert.equal(events[2].kind, 'explain');
  answer = new Error('down'); // still noted
  await say('you should do audiobooks as well');
  assert.equal(events[3].kind, 'suggestion');

  // A question he has no facts for is only an idea when the model says so.
  deps.classify = async () => ({ intent: 'about_shelf' });
  answer = { type: 'neither', reply: '', idea: '', names: [] };
  assert.match((await say('who founded the company behind it'))[0], /didn't follow/);
  answer = { type: 'cannot', reply: '', idea: 'Audiobooks', names: [] };
  assert.deepEqual(await say('can you play audiobooks for me'), ["I can't do that yet, but I'm passing your idea on."]);

  let prompt;
  await readIdea('x', 'he', ['Audiobooks'], { llm: async (q) => { prompt = q.prompt; } });
  assert.match(prompt, /in Hebrew[^]*- Audiobooks/);
  assert.equal(await handleIdea({ lang: 'en' }, 'x', deps, {}, false).then((r) => r.idea), 'Audiobooks');
});

test('the report counts how many people want the same idea', async () => {
  const { summarize } = await import('../server/shared/deweyReport.js');
  const e = (user_email, wanted) => ({ kind: 'suggestion', user_email, wanted, said: 'anything' });
  assert.deepEqual(summarize([e('a', 'Audiobooks'), e('a', 'Audiobooks'), e('b', 'Audiobooks'), e('a', 'Dark mode')]).ideas, [['Audiobooks', 2], ['Dark mode', 1]]);
});

test('an idea that was built leaves the open ones, until someone asks again', async () => {
  const { summarize } = await import('../server/shared/deweyReport.js');
  const e = (wanted, day, note) => ({ kind: 'suggestion', user_email: 'a', wanted, created_date: `2026-12-${day}`, ...(note && { reviewed: { note } }) });
  const rows = [e('Audiobooks', 20, 'Built.'), e('audiobooks', 21, 'Built.'), e('Dark mode', 22), e('Maps', 23, 'Not planned.')];
  const s = summarize(rows);
  assert.deepEqual(s.ideas, [['Dark mode', 1]]);
  assert.deepEqual(s.settled, [{ said: 'Maps', note: 'Not planned.' }, { said: 'audiobooks', note: 'Built.' }]);
  const again = summarize([...rows, e('Audiobooks', 24)]);
  assert.deepEqual(again.ideas, [['Dark mode', 1], ['Audiobooks', 1]]);
  assert.deepEqual(again.settled.map((i) => i.said), ['Maps']);
});
