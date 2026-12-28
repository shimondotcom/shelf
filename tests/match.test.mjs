// A book someone half remembers: found among their friends' books, or asked about once more.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env
const { handleMessage } = await import('../server/agent/conversation.js');
const { matchBooks } = await import('../server/agent/match.js');
const { complains } = await import('../server/agent/feedback.js');

const LETTERS = { book_id: 'b1', title: 'Letters for Life Guidance from the Rebbe', author: 'M. Schneerson', owner: 'Sam', source: 'friend', status: 'available' };
function chat(found = [LETTERS], mine = []) {
  let state = {};
  const c = { intent: {}, asked: [], kinds: [], state: () => state };
  const deps = {
    loadState: async () => structuredClone(state), saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => c.kinds.push(e.kind),
    classify: async (_t, _a, talk) => { c.talk = talk; return { title: '', ...c.intent }; }, converse: async () => 'It is a 2024 book.',
    findBooks: async (_u, q) => ({ mine: /for life/i.test(q.title) ? found : [], elsewhere: 0 }), myBooks: async () => mine,
    matchBooks: async (_u, words, q) => { c.asked.push([words, q.title]); return found.map((b) => ({ ...b, name: 'Letters for Life' })); },
    watchBook: async () => {}, requestBorrow: async (_u, b) => { c.borrowed = b.book_id; }, addWish: async () => {}, wishes: async () => [],
  };
  c.say = async (text, intent = {}) => { c.intent = intent; return (await handleMessage({ user: { id: 'u', email: 'd@x.com', full_name: 'Dana' }, text }, deps)).replies[0]; };
  return c;
}
const LOOSE = 'please find me that one about, like, letters from the Rebbe or something';
const described = { intent: 'find_book', title: '', request: 'A book about letters from the Rebbe' };

test('a loose description finds the friend who has it', async () => {
  const c = chat();
  assert.equal(await c.say(LOOSE, described), '📚 I think you mean Letters for Life. Sam has it. Want me to ask to borrow it?');
  assert.match(c.asked[0][0], /^A book about letters from the Rebbe/);
  await c.say('yes');
  assert.equal(c.borrowed, 'b1');
  // A title that is slightly off, caught without the model.
  const t = chat();
  assert.match(await t.say('who has Letters from the Rebbe?'), /^📚 I think you mean Letters for Life/);
  assert.equal(t.asked[0][1], 'Letters from the Rebbe');
  assert.match(await chat([{ ...LETTERS, status: 'checked_out' }]).say(LOOSE, described), /lent out right now\. Want me to tell you when it's back\?$/);
  assert.match(await chat([LETTERS, { ...LETTERS, book_id: 'b2', owner: 'Ann' }]).say(LOOSE, described), /^📚 Could it be one of these\?\n1\. Letters for Life by M\. Schneerson \(Sam\)\n2\. /);
});

test('"no, that\'s not it": what else do you remember?', async () => {
  for (const no of ["No that’s not it!", 'no', 'not that one']) {
    const c = chat();
    await c.say(LOOSE, described);
    assert.match(await c.say(no, { intent: 'complaint' }), /^OK, not that one\. What else do you remember/, no);
  }
  assert.ok(complains("No that's not it!") && !complains('Not That Bad'));
  // With nothing like it, he asks instead of naming a title they never gave.
  assert.equal(await chat([]).say(LOOSE, described), "I couldn't find that one among your friends' books. Do you remember the title or the author?");
  // About an earlier offer it isn't a no: he says sorry and asks.
  const w = chat([]);
  await w.say('who has Emma?');
  assert.match(await w.say("No that's not it!"), /^Sorry about that/);
});

test('talking about a book mentions the friend who has it, once', async () => {
  const c = chat();
  const about = { intent: 'chat', title: 'Letters for Life' };
  assert.match(await c.say('what is letters for life then?', about), /^It is a 2024 book\.\n\n📚 Sam has Letters for Life\. Want me to ask to borrow it\?$/);
  assert.equal(await c.say('is it any good?', about), 'It is a 2024 book.');
  assert.deepEqual(c.kinds, ['chat_find', 'chat']);
  assert.doesNotMatch(JSON.stringify(c.talk), /Sam/);
  assert.equal(await chat([LETTERS], [{ id: 'm', title: 'Letters for Life' }]).say('what is letters for life then?', about), 'It is a 2024 book.');
});

test('the model gets titles and authors, never whose they are', async () => {
  let prompt;
  const llm = async (q) => { prompt = q.prompt; return { matches: [{ n: 1, name: 'Letters for Life' }, { n: 9, name: 'x' }] }; };
  const out = await matchBooks('letters from the rebbe', { title: 'Letters from the Rebbe' }, [{ ...LETTERS, book_id: 'z', title: 'Emma' }, LETTERS, { ...LETTERS, book_id: 'b3', owner: 'Ann' }], { llm });
  assert.deepEqual(out.map((b) => [b.book_id, b.name]), [['b1', 'Letters for Life']]);
  assert.match(prompt, /1\. Letters for Life Guidance from the Rebbe by M\. Schneerson\n2\. Emma/);
  assert.doesNotMatch(prompt, /Sam|Ann/);
});

test('when the model fails: two telling words in common, not one, and not everyday words', async () => {
  const llm = async () => { throw new Error('down'); };
  const books = [{ ...LETTERS, book_id: 'z', title: 'The Rebbe: A Biography' }, { ...LETTERS, book_id: 'y', title: 'Something Borrowed', author: 'E. Giffin' }, LETTERS, { ...LETTERS, book_id: 'b3', owner: 'Ann' }];
  const ids = async (words, title = '') => (await matchBooks(words, { title }, books, { llm })).map((b) => b.book_id);
  assert.deepEqual(await ids("I wanna borrow the book that's about, like, letters from the Rebbe or something. I think maybe one or two friends have it."), ['b1']);
  const long = [{ ...LETTERS, title: 'Letters for Life Guidance for Emotional Wellness from the Lubavitcher Rebbe' }];
  assert.equal((await matchBooks('letters rebbe', {}, long, { llm }))[0].name, 'Letters for Life Guidance for Emotional Wellness');
  assert.deepEqual(await ids('something about cooking I could borrow'), []);
  assert.deepEqual(await ids('who has Dune?', 'Dune'), []);
});

test('two books with one main title on the same shelf: the one they named, or both titles', async () => {
  const { handleFind } = await import('../server/agent/find.js');
  const book = (book_id, title, owner = 'Dana') => ({ book_id, title, owner, source: 'friend', area: 'Jaffa', status: 'available' });
  const find = async (title, mine) => (await handleFind({ lang: 'en' }, { title, author: '' }, { findBooks: async () => ({ mine, elsewhere: 0 }) }, {}));
  const both = [book('a', 'Good Tea A Short History'), book('b', 'Good Tea: Fifty Recipes')];
  const one = await find('Good Tea Fifty Recipes', both);
  assert.deepEqual(one.state.offer.options.map((o) => o.book_id), ['b']);
  assert.match(one.replies[0], /^📚 Dana \(Jaffa\) has Good Tea\. Want me/);
  const two = await find('Good Tea', both);
  assert.equal(two.replies[0], "📚 1 person you know has Good Tea:\n1. Good Tea A Short History, Dana (Jaffa)\n2. Good Tea: Fifty Recipes, Dana (Jaffa)\nReply with a number and I'll ask to borrow it.");
  // Two copies of the same book are one, and two people are still two.
  assert.equal((await find('Emma', [book('a', 'Emma'), book('b', 'Emma')])).state.offer.options.length, 1);
  assert.match((await find('Emma', [book('a', 'Emma'), book('b', 'Emma', 'Sam')])).replies[0], /2 people you know have Emma:\n1\. Dana \(Jaffa\)\n2\. Sam/);
});
