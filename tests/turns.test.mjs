// Messages sent one after another (server/agent/turns.js), and staying on the subject when suggesting books.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env
const { handleMessage } = await import('../server/agent/conversation.js');
const { joinable, takeTurn } = await import('../server/agent/turns.js');
const { transcript } = await import('../server/agent/talk.js');

const user = { id: 'u', email: 'D@x.com' };
function table() {
  let rows = [];
  let clock = Date.now();
  return { rows: () => rows, DeweyTurn: {
    create: async (r) => { if (rows.some((x) => x.id === r.id)) throw new Error('duplicate'); rows.push({ ...r, created_date: r.created_date || new Date(clock++).toISOString() }); },
    filter: async () => rows.map((r) => ({ ...r })),
    update: async (id, patch) => { Object.assign(rows.find((r) => r.id === id), patch); },
    delete: async (id) => { rows = rows.filter((r) => r.id !== id); },
  } };
}
const wait = () => new Promise((r) => { setTimeout(r, 1); });
const msg = (sid, text, more = {}) => ({ sid, text, media: [], audio: [], payload: '', replyTo: '', ...more });

test('a second message sent while he thinks is answered together with the first', async () => {
  const entities = table();
  const first = await takeTurn(user, msg('1', 'The closest available to me??'), { entities, wait });
  const waiting = takeTurn(user, msg('2', 'From my friends'), { entities, wait });
  await wait();
  assert.equal(await first.next('borrow_request'), false); // something was done: never dropped
  assert.equal(await first.next('nearby'), true);
  await first.done();
  const second = await waiting;
  assert.equal(second.text, 'The closest available to me??\nFrom my friends');
  assert.equal(await second.next('recommend'), false); // nothing after it
  await second.done();
  assert.deepEqual(entities.rows(), []);
});

test('what stands on its own waits its turn and is answered alone', async () => {
  for (const [text, more] of [['2'], ['yes'], ['who has Dune?'], ['Join ABC2DEF3'], ['look at this', { media: [{}] }], ['tell me more', { replyTo: 'SM1' }]]) assert.equal(joinable(msg('x', text, more)), false, text);
  const entities = table();
  const first = await takeTurn(user, msg('1', 'suggest something funny'), { entities, wait });
  const waiting = takeTurn(user, msg('2', 'who has Dune?'), { entities, wait });
  await wait();
  assert.equal(await first.next('recommend'), false);
  await first.done();
  assert.equal((await waiting).text, 'who has Dune?');
  // One left behind by a request that died doesn't hold him up, and neither does a broken table.
  const old = table();
  await old.DeweyTurn.create({ id: 'old', text: 'x y', created_date: new Date(Date.now() - 600000).toISOString() });
  assert.equal((await takeTurn(user, msg('3', 'hello again'), { entities: old, wait })).text, 'hello again');
  assert.equal(old.rows().length, 1);
  const broken = { DeweyTurn: { create: async () => { throw new Error('no table'); } } };
  assert.equal((await takeTurn(user, msg('4', 'hello'), { entities: broken })).text, 'hello');
});

function shelf(picks, more = {}) {
  let state = {};
  const c = { asked: [], kinds: [], state: () => state, picks, intent: {} };
  const book = (n, title) => ({ book_id: n, title, author: 'A. Writer', owner: 'Samantha' });
  const deps = {
    loadState: async () => structuredClone(state), saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => c.kinds.push(e.kind),
    classify: async () => ({ title: '', ...c.intent }), converse: async () => 'An answer.',
    availableBooks: async () => ({ total: 2, books: [book('1', 'The Sea Around Us'), book('2', 'Emma')] }),
    pickBooks: async (request, books, _l, known) => { c.asked.push({ request, ...known }); return c.picks.map((p) => ({ book: books[p.n - 1], why: p.why, close: p.close })); },
    beyond: async () => { c.searched = true; return [{ title: 'Other Minds', author: 'Peter Godfrey-Smith', why: '' }]; },
    addWish: async (_u, w) => { c.wish = w; }, wishes: async () => [], requestBorrow: async (_u, b) => { c.borrowed = b.title; },
    ...more,
  };
  c.say = async (text, extra = {}) => (await handleMessage({ user: { ...user, full_name: 'Dana' }, text, ...extra }, deps)).replies[0];
  return c;
}
const CLOSE = [{ n: 1, why: 'Life in the ocean', close: true }];

test('the closest books friends have, for the subject they were talking about', async () => {
  const c = shelf(CLOSE);
  c.intent = { intent: 'recommend', request: 'The book closest to the subject of octopuses', only_friends: true };
  assert.equal(await c.say('The closest available to me??\nFrom my friends'), `📚 Nobody you know has exactly that. The closest:
1. The Sea Around Us by A. Writer (Samantha): Life in the ocean
Reply with a number and I'll ask to borrow it.`);
  assert.equal(c.asked[0].request, 'The book closest to the subject of octopuses');
  assert.ok(!c.searched);
  // Without "from my friends", also some from elsewhere, each number doing the right thing.
  c.intent = { intent: 'recommend', request: 'A book about octopuses' };
  assert.match(await c.say('suggest something on octopuses'), /The closest:\n1\. The Sea[^]*Worth a look elsewhere:\n2\. Other Minds by Peter Godfrey-Smith\nhttps:[^]*Reply with a number, and/);
  assert.deepEqual(c.asked[1].suggested, ['The Sea Around Us']);
  assert.doesNotMatch(transcript(c.state().talk), /Samantha|Sea Around/);
  assert.match(transcript(c.state().talk), /2\. Other Minds/);
  await c.say('2');
  assert.equal(c.wish.title, 'Other Minds');
  assert.equal(c.borrowed, undefined);
  await c.say('1');
  assert.equal(c.borrowed, 'The Sea Around Us');
});

test('"your recommendations aren\'t good": better ones, or what do you like?', async () => {
  const c = shelf(CLOSE);
  c.intent = { intent: 'bad_picks', request: '' };
  assert.match(await c.say("Your recommendations aren't good"), /^Sorry, those missed the mark\. What do you like\?/);
  c.intent = { intent: 'bad_picks', request: 'Something like octopuses', only_friends: true };
  assert.match(await c.say("Your recommendations aren't good"), /^Sorry about those\. Let me try again\.\n\n📚/);
  assert.ok(c.searched); // friends' books missed, so he looks further
  assert.deepEqual(c.kinds, ['complaint', 'complaint']);
  const none = shelf([], { beyond: async () => [] });
  none.intent = { intent: 'bad_picks', request: 'Something like octopuses' };
  assert.match(await none.say('none of these please'), /^Sorry, those missed the mark/);
});

test('an answer dropped for the next message leaves no trace', async () => {
  const c = shelf(CLOSE);
  c.intent = { intent: 'chat' };
  assert.equal(await c.say('what is an octopus', { next: async (kind) => kind === 'chat' }), undefined);
  assert.deepEqual([c.state(), c.kinds], [{}, []]);
});
