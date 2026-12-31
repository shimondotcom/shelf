import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { handleMessage } = await import('../server/agent/conversation.js');
const { ACCOUNT_TOPICS } = await import('../server/agent/account.js');
const { TOPICS } = await import('../server/agent/about.js');

const SAM = { type: 'borrow', id: 'b1', request_id: 'r1', title: 'Dune', who: 'Sam', due: '2027-01-20' };
const ANN = { type: 'more', id: 'b2', extension_id: 'e1', title: 'Emma', who: 'Ann', due: '2027-02-03' };
const FRIEND = { type: 'friend', id: 'c1', title: '', who: 'Noa' };
const JOIN = { type: 'join', id: 'j1', title: '', who: 'Ben', group: 'Book Club' };

function chat({ waiting = [], handovers = [], deposits = [], fails = null, ...rest } = {}) {
  let state = {};
  let topic = '';
  const done = [];
  const deps = {
    today: () => '2027-01-01',
    loadState: async () => structuredClone(state),
    saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'https://shelf.is/s',
    joinByCode: async () => ({}),
    people: async () => ({ friends: ['Sam'], groups: [] }),
    findBooks: async () => ({ mine: [], elsewhere: 0 }),
    classify: async () => ({ intent: topic ? 'question' : 'other', topic, title: '', author: '', group_name: '', person: '', until: '', days: 0 }),
    interpret: async () => null,
    openRequests: async () => waiting.filter((i) => i.type === 'borrow'),
    openExtensions: async () => [],
    contacts: async () => [],
    borrowedBooks: async () => [],
    myBooks: async () => [
      { id: 'b1', title: 'Dune', status: 'checked_out', who: 'Sam' }, { id: 'b2', title: 'Emma', status: 'available' },
      { id: 'b3', title: 'Diary', status: 'personal', hidden: true }, { id: 'b4', title: 'Momo', status: 'personal' },
    ],
    waiting: async () => waiting,
    openHandovers: async () => handovers,
    deposits: async () => deposits,
    askedFor: async () => [{ title: 'Ulysses', who: 'Ann', status: 'pending' }, { title: 'Holes', who: 'A member', status: 'pending', more: true }],
    waitlists: async () => ({ mine: [{ title: 'Dune', names: ['Ann', 'A member'] }], on: ['Holes'] }),
    invitesLeft: async () => 7,
    signInLink: async () => 'https://shelf.is/in',
    settings: async () => ({ name: 'Dana', username: 'dana', email: 'dana@example.com', channel: 'both', language: 'English', area: '', sharing: true, reminders: false, summary: true, newBooks: true, pickup: true }),
    ratings: async () => ({ count: 2, average: 4.5, always_on_time: true }),
    plan: async () => ({ billing: true, plan: 'free', groups: 1, limit: 2 }),
    answerWaiting: async (_u, item, yes) => { if (fails) throw Object.assign(new Error('x'), { status: fails }); done.push([item.type, item.id, yes]); return 'done'; },
    doTask: async (_u, kind, d) => { if (fails) throw Object.assign(new Error('x'), { status: fails }); done.push([kind, d.book.request_id || d.book.extension_id]); return {}; },
    ...rest,
  };
  const say = async (text, about = '') => { topic = about; return (await handleMessage({ user: { id: 'u', email: 'dana@example.com' }, text }, deps)).replies[0]; };
  return { say, done, state: () => state };
}

test('every account topic is one the model can choose', async () => {
  for (const t of ACCOUNT_TOPICS) assert.ok(TOPICS.includes(t), t);
  const { readFile } = await import('node:fs/promises');
  const prompt = await readFile(new URL('../server/agent/interpret.js', import.meta.url), 'utf8');
  for (const t of ACCOUNT_TOPICS) assert.ok(prompt.includes(`- "${t}":`), t);
});

test('one borrow request is asked at once, and a yes or no answers it', async () => {
  let c = chat({ waiting: [SAM, FRIEND] });
  assert.equal(await c.say('do i have any borrow requests?', 'requests'), 'Sam wants to borrow Dune. Would you like to lend it? Reply yes or no.');
  await c.say('yes');
  assert.deepEqual(c.done, [['approve', 'r1']]);

  c = chat({ waiting: [SAM] });
  await c.say('do i have any borrow requests?', 'requests');
  assert.match(await c.say('no'), /I let Sam know/);
  assert.deepEqual(c.done, [['decline', 'r1']]);

  c = chat({ waiting: [SAM] });
  await c.say('do i have any borrow requests?', 'requests');
  assert.match(await c.say('never mind'), /leave it as it is/);
  assert.deepEqual(c.done, []);
});

test('several are a list, and a number picks the one to answer', async () => {
  const c = chat({ waiting: [SAM, ANN, FRIEND, JOIN] });
  assert.equal(await c.say('anything waiting for me?', 'waiting'), [
    '4 things are waiting for your answer:', '1. Sam wants to borrow Dune.', '2. Ann wants to keep Emma until February 3.',
    '3. Noa wants to be your friend on Shelf.', '4. Ben wants to join Book Club.', 'Reply with a number to answer it.'].join('\n'));
  assert.equal(await c.say('4'), 'Ben wants to join Book Club. Reply yes or no.');
  assert.deepEqual(c.done, []);
  assert.equal(await c.say('no'), 'done');
  await c.say('requests?', 'requests');
  await c.say('2');
  assert.match(await c.say('yes'), /Ann has until February 3/);
  assert.deepEqual(c.done, [['join', 'j1', false], ['approve', 'e1']]);
});

test('a yes to something else said later answers nothing', async () => {
  const c = chat({ waiting: [SAM] });
  await c.say('do i have any borrow requests?', 'requests');
  await c.say('what is my rating?', 'ratings');
  await c.say('yes');
  assert.deepEqual(c.done, []);
});

test('says when a request changed in the meantime, and when nothing waits', async () => {
  const c = chat({ waiting: [FRIEND], fails: 409 });
  await c.say('anything waiting?', 'waiting');
  assert.match(await c.say('yes'), /already changed/);
  const none = chat();
  assert.equal(await none.say('any requests?', 'requests'), 'No borrow requests are waiting for your answer right now.');
  assert.equal(await none.say('notifications', 'waiting'), 'Nothing is waiting for your answer right now.');
  assert.match(await chat({ handovers: [{ id: 'r', role: 'lender', who: 'Sam', title: 'Dune' }] }).say('any requests?', 'requests'), /You said yes to Sam for Dune/);
});

test('the rest of their account', async () => {
  const c = chat({ deposits: [{ title: 'Dune', amount: '$20', role: 'lender', status: 'active', who: 'Sam' }] });
  assert.equal(await c.say('what have I asked for?', 'asked_for'), "What you've asked for:\n• Ulysses (Ann, waiting for an answer)\n• more time for Holes (A member, waiting for an answer)");
  assert.equal(await c.say('list my books', 'my_titles'), "📚 You have 4 books on your shelf.\n• Dune (Sam)\n• Emma\n• Diary (only you see it)\n• Momo (you're reading it)");
  assert.equal(await c.say('which are hidden?', 'not_lending'), "On your shelf, but not for lending:\n• Diary (only you see it)\n• Momo (you're reading it)");
  assert.equal(await c.say('my waitlist', 'waitlists'), "Waiting for your books:\n• Dune (Ann, A member)\nYou're on the waitlist for: Holes.");
  assert.match(await c.say('how many invites do I have left?', 'invites'), /^You have 7 invites left\./);
  const settings = await c.say('what are my settings?', 'settings');
  assert.match(settings, /Name: Dana\nShelf link: shelf\.is\/shelf\/dana\n/);
  assert.match(settings, /Neighborhood or town: not set\n.*WhatsApp and email\n/);
  assert.match(settings, /Reading reminders: off\nWeekly reading summary: on/);
  assert.equal(await c.say('what is the link to my shelf', 'my_link'), "Here's your shelf on the web (the link signs you in, so don't share it): https://shelf.is/in\nTo show your shelf to others: shelf.is/shelf/dana");
  assert.equal(await c.say('my rating', 'ratings'), '⭐ 4.5 out of 5, from 2 reviews.\nYou always return books on time.');
  assert.match(await c.say('what plan am I on?', 'plan'), /free plan\. Groups you run: 1 of 2/);
  assert.equal(await c.say('my deposits', 'deposits'), 'Your deposits:\n• Dune: $20 (Sam, nothing charged)\nYou have no saved card. To save one, text "card".');
});
