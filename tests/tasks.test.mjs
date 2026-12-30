import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { handleMessage } = await import('../server/agent/conversation.js');
const { guessPeople, readTask, sameName } = await import('../server/agent/tasks.js');
const { explain, facts } = await import('../server/agent/explain.js');
const { extendButton, handleAlertReply } = await import('../server/agent/alerts.js');

const MINE = [
  { id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'checked_out', who: 'Dana Levi', due: '2027-01-10' },
  { id: 'b2', title: 'Emma', author: 'Jane Austen', status: 'checked_out', who: 'Sam', due: '' },
  { id: 'b3', title: 'Sapiens: A Brief History of Humankind', author: 'Yuval Noah Harari', status: 'available', who: 'A member', due: '' },
  { id: 'b4', title: 'Homo Deus', author: 'Yuval Noah Harari', status: 'available', who: 'A member', due: '' },
  { id: 'b5', title: 'Diary', author: '', status: 'personal', who: 'A member', due: '' },
];
const BORROWED = [{ id: 'x1', title: 'Ulysses', author: '', status: 'checked_out', who: 'Noa', due: '2027-01-05' }];
const none = { intent: 'other', topic: '', title: '', author: '', group_name: '', person: '', until: '', days: 0 };

function chat({ mine = MINE, borrowed = BORROWED, requests = [], sent = [], waiting = [], extensions = [], result = {}, fails = null, state = {}, contacts = [{ id: 'c1', name: 'Dana Levi' }, { id: 'c2', name: 'Ari' }] } = {}) {
  let next = none;
  const done = [];
  const asked = []; // the requests a yes to removing a book also answers
  const deps = {
    today: () => '2027-01-01',
    loadState: async () => structuredClone(state),
    saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    shelfUrl: () => 'https://shelf.is/s',
    joinByCode: async () => ({}),
    people: async () => ({ friends: ['Dana Levi'], groups: [] }),
    removeFriend: async (_u, name) => { done.push(['unfriend', name]); return ['Dana Levi']; },
    findBooks: async (_u, q) => { done.push(['find', q.title]); return { mine: [], elsewhere: 0 }; },
    classify: async () => ({ ...none, ...next }),
    explain: async () => 'Lending is free.',
    interpret: async () => null,
    myBooks: async () => mine,
    borrowedBooks: async () => borrowed,
    shelfTotals: async () => ({ books: 1, people: 1 }),
    openRequests: async () => requests,
    sentRequests: async () => sent,
    waitingFor: async (_u, ids) => waiting.filter((r) => ids.includes(r.book_id)),
    openExtensions: async () => extensions,
    contacts: async () => contacts,
    doTask: async (_u, kind, d) => { if (fails) throw Object.assign(new Error('x'), { status: fails }); if (kind === 'remove') asked.push(d.book.requests); done.push([kind, d.book.id, d.to?.id || d.to?.email || '', d.date || '']); return result; },
  };
  const say = async (text, meaning = none) => { next = meaning; return (await handleMessage({ user: { id: 'u', email: 'me@example.com' }, text }, deps)).replies[0]; };
  return { say, done, asked, state: () => state };
}

test('lending a book by text, after a yes', async () => {
  const c = chat();
  assert.equal(await c.say('I gave Dana Sapiens for two weeks', { intent: 'lend', title: 'Sapiens', person: 'Dana', days: 14 }),
    "Mark Sapiens as lent to Dana Levi, due back January 15? I'll let them know.\nReply yes or no.");
  assert.deepEqual(c.done, []);
  assert.equal(await c.say('until Feb 1 is better', { intent: 'other', until: '2027-02-01' }), "Mark Sapiens as lent to Dana Levi, due back February 1? I'll let them know.\nReply yes or no.");
  assert.match(await c.say('yes'), /^✓ Sapiens is marked as lent to Dana Levi, due back February 1\. Happy lending! 🤗$/);
  assert.deepEqual(c.done, [['lend', 'b3', 'c1', '2027-02-01']]);
});

test('lending asks for the book and the person when they are missing', async () => {
  const c = chat();
  assert.equal(await c.say('I lent out a book', { intent: 'lend' }), 'Which book? Tell me its title.');
  assert.match(await c.say('Homo Deus'), /^Who did you lend Homo Deus to\?\n1\. Dana Levi\n2\. Ari\nReply with a number/);
  assert.match(await c.say('Tal tal@example.com'), /^Mark Homo Deus as lent to Tal, due back January 31\?/);
  await c.say('yes');
  assert.deepEqual(c.done, [['lend', 'b4', 'tal@example.com', '2027-01-31']]);
});

test('lending to a phone number, with the message to send them', async () => {
  const c = chat({ result: { invite: { message: 'Tap this', phone: '+972541234567' } } });
  await c.say('I lent out Sapiens', { intent: 'lend', title: 'Sapiens' });
  assert.match(await c.say('Tal 054-123-4567'), /^Mark Sapiens as lent to Tal, due back January 31\? You'll get a message to send them/);
  assert.match(await c.say('yes'), /^✓ Sapiens is marked as lent to Tal[^\n]*\n\nNow send them this message\./);
  assert.equal(c.done.length, 1);
  await c.say('I lent out Homo Deus', { intent: 'lend', title: 'Homo Deus' });
  assert.match(await c.say('0541234567'), /lent to \+972541234567,/);
});

const FRIENDS = [
  { id: 'c1', name: 'Dana Levi', friend: true, joined: true, address: 'dl@example.com' },
  { id: 'c2', name: '', friend: true, joined: false, address: 'myron.s@example.com' },
  { id: 'c3', name: 'Michael Stone', friend: true, joined: true, address: 'mstone@example.com' },
  { id: 'c4', name: 'Miron Gal' }, // shares a group, so he's never a guess
];

test('a friend without a name is guessed from their address, and asked about first', async () => {
  const c = chat({ contacts: FRIENDS });
  assert.equal(await c.say('lend Sapiens to myron', { intent: 'lend', title: 'Sapiens', person: 'myron' }),
    "Did you mean Myron (myron.s@example.com)?\nMark Sapiens as lent to Myron (myron.s@example.com), due back January 31? They're not on Shelf yet, so they'll get an email with an invitation.\nReply yes or no.");
  assert.deepEqual(c.done, []);
  // "No" is about the name, so he asks who.
  assert.match(await c.say('no'), /^Who did you lend Sapiens to\?\n1\. Dana Levi\n2\. Michael Stone\n3\. Miron Gal\n4\. myron\.s@example\.com\n/);
  assert.match(await c.say('Micheal'), /^Did you mean Michael Stone\?\nMark Sapiens .*I'll let them know\./);
  await c.say('yes');
  assert.deepEqual(c.done, [['lend', 'b3', 'c3', '2027-01-31']]);
});

test('"never mind" to a guess drops the loan', async () => {
  const c = chat({ contacts: FRIENDS });
  await c.say('lend Sapiens to myron', { intent: 'lend', title: 'Sapiens', person: 'myron' });
  assert.equal(await c.say('never mind'), "OK, I'll leave it as it is.");
  assert.deepEqual(c.done, []);
});

test('no guess: he says so, and a guess is only ever a friend', async () => {
  const c = chat({ contacts: FRIENDS });
  assert.match(await c.say('lend Sapiens to Zebulon', { intent: 'lend', title: 'Sapiens', person: 'Zebulon' }), /^I don't see Zebulon among your friends on Shelf\.\nWho did you lend/);
  assert.equal(await c.say('never mind'), "OK, I'll leave it as it is.");
  const ids = (said) => guessPeople(said, FRIENDS).map((p) => p.id);
  assert.deepEqual([ids('myron'), ids('Micheal'), ids('Stone'), ids('Dnaa Levi'), ids('Miron')], [['c2'], ['c3'], ['c3'], ['c1'], ['c2']]);
  for (const t of ['Al', 'my', 'Sam', 'thanks', 'example']) assert.deepEqual(ids(t), [], t);
});

test('a borrow request says which book was handed over', async () => {
  const c = chat({ requests: [{ id: 'r1', book_id: 'b4', title: 'Homo Deus', name: 'Ari', status: 'approved', due: '2027-03-01' }] });
  assert.match(await c.say('gave Ari the book', { intent: 'lend', person: 'Ari' }), /Homo Deus as lent to Ari, due back March 1/);
});

test('returned: one, several, and the other way round', async () => {
  const c = chat();
  assert.equal(await c.say('she returned it', { intent: 'got_back' }), 'Which one?\n1. Dune (Dana Levi)\n2. Emma (Sam)\nReply with a number.');
  assert.match(await c.say('1'), /Mark Dune as back from Dana Levi\?/);
  await c.say('yes');
  assert.match(await c.say('Sam brought it back', { intent: 'got_back', person: 'Sam' }), /Mark Emma as back from Sam\?/);
  assert.equal(await c.say('no'), "OK, I'll leave it as it is.");
  assert.match(await c.say('Ulysses is back', { intent: 'got_back', title: 'Ulysses' }), /Mark Ulysses as returned to Noa\?/);
  await c.say('yes');
  assert.deepEqual(c.done, [['got_back', 'b1', '', ''], ['gave_back', 'x1', '', '']]);
});

test('more time, from either side', async () => {
  const c = chat();
  assert.match(await c.say('can I keep it another week?', { intent: 'ask_time', days: 7 }), /^Ask Noa if you can keep Ulysses until January 12\?/);
  assert.match(await c.say('yes'), /I asked Noa/);
  assert.match(await c.say('Dana can keep Dune till March 3', { intent: 'give_time', person: 'Dana', title: 'Dune', until: '2027-03-03' }), /^Give Dana Levi until March 3 to return Dune\?/);
  await c.say('ok');
  assert.deepEqual(c.done, [['ask_time', 'x1', '', '2027-01-12'], ['give_time', 'b1', '', '2027-03-03']]);
});

test('reminders say so when they could not be sent', async () => {
  for (const [sent, reply] of [[true, /I sent Dana Levi a reminder/], ['already', /already got a reminder today/], [false, /can't reach Dana Levi/]]) {
    const c = chat({ result: { sent } });
    assert.match(await c.say("remind Dana it's due", { intent: 'remind', person: 'Dana' }), /^Send Dana Levi a reminder about Dune\?/);
    assert.match(await c.say('yes'), reply);
  }
});

test('managing the shelf', async () => {
  const c = chat();
  assert.match(await c.say('Remove Sapiens'), /^Remove Sapiens from your shelf\? This can't be undone\./);
  await c.say('yes');
  assert.match(await c.say("don't lend Homo Deus", { intent: 'hide', title: 'Homo Deus' }), /^Keep Homo Deus to yourself\?/);
  await c.say('yes');
  assert.match(await c.say('people can borrow Diary now', { intent: 'show', title: 'Diary' }), /^Let people borrow Diary again\?/);
  await c.say('yes');
  assert.match(await c.say('delete Dune please', { intent: 'remove', title: 'Dune' }), /lent out right now/);
  assert.equal(await c.say('which books do I have by Harari?', { intent: 'question', topic: 'my_books', author: 'Harari' }), 'You have 2 books by Harari:\n• Sapiens\n• Homo Deus');
  assert.deepEqual(c.done, [['remove', 'b3', '', ''], ['hide', 'b4', '', ''], ['show', 'b5', '', '']]);
  await c.say('remove Dana Levi');
  assert.deepEqual(c.done.at(-1), ['unfriend', 'Dana Levi']);
});

test('a later yes, or a longer sentence starting with yes, changes nothing', async () => {
  const c = chat();
  await c.say('Remove Sapiens');
  await c.say('who has Piranesi');
  await c.say('yes');
  await c.say('Remove Sapiens');
  await c.say('ok how many books do I have', { intent: 'question', topic: 'my_books' });
  await c.say('yes');
  assert.deepEqual(c.done, [['find', 'Piranesi']]);
});

test('a book that changed in the meantime', async () => {
  const c = chat({ fails: 409 });
  await c.say('Remove Sapiens');
  assert.equal(await c.say('yes'), 'That has already changed, so I left it alone.');
});

test('works while photo guesses wait for an answer', async () => {
  const pending = [{ guess: { title: 'Momo' }, match: { title: 'Momo' } }];
  const c = chat({ state: { pending } });
  assert.match(await c.say('Dana returned Dune', { intent: 'got_back', person: 'Dana', title: 'Dune' }), /Mark Dune as back/);
  await c.say('yes');
  assert.deepEqual(c.done, [['got_back', 'b1', '', '']]);
  assert.equal(c.state().pending.length, 1);
});

test('questions about Shelf, and thanks', async () => {
  const c = chat();
  assert.equal(await c.say('is this free?', { intent: 'about_shelf' }), 'Lending is free.');
  assert.equal(await c.say('thanks so much', { intent: 'thanks' }), '❤️');
});

test('explanations come only from the facts, and not a guess', async () => {
  let prompt;
  const llm = (r) => async (q) => { prompt = q.prompt; return r; };
  assert.equal(await explain('is it free?', 'he', { llm: llm({ known: true, reply: ' כן ' }) }), 'כן');
  assert.match(prompt, /Hebrew/);
  assert.equal(await explain('who won the cup?', 'en', { llm: llm({ known: false, reply: 'Spain' }) }), null);
  const was = process.env.DEPOSITS_ENABLED;
  delete process.env.DEPOSITS_ENABLED;
  assert.match(facts(), /Deposits.*Shelf has none right now/);
  if (was !== undefined) process.env.DEPOSITS_ENABLED = was;
});

test('names and short answers', () => {
  assert.ok(sameName('dana', 'Dana Levi') && sameName('Dana L', 'Dana Levi'));
  assert.ok(!sameName('Dan', 'Dana Levi') && !sameName('Dana Cohen', 'Dana Levi'));
  assert.equal(readTask('yes but first who has Dune', { step: 'confirm' }), null);
  assert.deepEqual(readTask('כן', { step: 'confirm' }), { yes: true });
});

test('answering a request for more time with a button', async () => {
  assert.deepEqual(extendButton('extend:approve:e1'), { action: 'approve', requestId: 'e1' });
  const calls = [];
  const entities = { ExtensionRequest: { get: async () => ({ id: 'e1', borrower_name: 'Dana', book_title: 'Dune' }) } };
  const reply = await handleAlertReply({ user: { email: 'me@example.com' }, contact: { lang: 'en' }, text: 'Approve', payload: 'extend:approve:e1' },
    { entities, invoke: async (...a) => { calls.push(a); return { data: { status: 'approved' } }; } });
  assert.deepEqual(reply, ["✓ Dana can keep Dune longer. I let them know. That's kind of you! 💛"]);
  assert.deepEqual(calls, [['handleExtensionRequest', { action: 'approve', extensionRequestId: 'e1' }, { actorEmail: 'me@example.com' }]]);
});

test('the words in the request emails are understood in every language, without the model', async () => {
  const { readAnswer } = await import('../server/shared/requestAnswers.js');
  const { EMAIL_LANGS, translator } = await import('../server/shared/emailText.js');
  for (const lang of EMAIL_LANGS) {
    for (const [kind, text] of [['approve', 'Tell {name} yes'], ['decline', 'Tell {name} no']]) {
      for (const name of ['Sam', 'נועה', 'Anne-Marie']) assert.deepEqual(readAnswer(translator(lang).t(text, { name })), { kind, person: name, lang });
    }
  }
  assert.equal(readAnswer('Tell me about Dune'), null);
  const c = chat({ requests: [{ id: 'r1', book_id: 'b3', title: 'Sapiens', name: 'Dana Levi', status: 'pending' }, { id: 'r2', book_id: 'b4', title: 'Homo Deus', name: 'Ari', status: 'pending' }] });
  assert.equal(await c.say('Tell Dana yes'), 'Tell Dana Levi yes, they can borrow Sapiens?\nReply yes or no.');
  const how = await c.say('yes');
  assert.match(how.text, /^✓ Dana Levi knows it's a yes\. How should they get "Sapiens"\?/);
  assert.deepEqual(how.buttons.map((b) => b.id), ['hand:pickup:r1', 'hand:meet:r1', 'lend:handover:r1']);
  assert.deepEqual(c.done, [['approve', 'b3', '', '']]);
});

test('a request for more time is answered by text too, with the date they asked for', async () => {
  const extensions = [{ id: 'e1', book_id: 'b1', title: 'Dune', name: 'Dana Levi', due: '2027-01-20' }];
  const c = chat({ extensions });
  assert.equal(await c.say('Tell Dana no'), 'Tell Dana Levi the due date for Dune stays the same?\nReply yes or no.');
  assert.equal(await c.say('yes'), 'OK, I let Dana Levi know the due date for Dune stays the same.');
  assert.match(await c.say('Dana can keep it', { intent: 'give_time', person: 'Dana' }), /^Give Dana Levi until January 20 to return Dune\?/);
  assert.match(await c.say('yes'), /^✓ Dana Levi has until January 20 now/);
  assert.deepEqual(c.done.map(([kind]) => kind), ['decline', 'approve']);
  assert.match(await c.say('Dana can have a week', { intent: 'give_time', person: 'Dana', days: 7 }), /until January 17/);
});

// Books just added by mistake (takeBack.js).
const { readTakeBack } = await import('../server/agent/takeBack.js');
const NEW = [['n1', 'Dune'], ['n2', 'Emma'], ['n3', 'Momo']].map(([id, title]) => ({ id, title, author: '', status: 'available', who: 'A member', due: '' }));
const justAdded = (n = 3) => ({ last_added: { at: Date.now(), books: NEW.slice(0, n).map(({ id, title }) => ({ id, title })) } });

test('what people write to take a book back', () => {
  const one = { one: true };
  for (const [text, meant] of [
    ['undo', one], ['no, delete', one], ['not that one', one], ["I didn't mean to add that", one], ['oops, that was a mistake', one], ['take it off my shelf', one],
    ["don't add it please", one], ["I don't want it on my shelf", one], ['added by mistake', one], ['לא, תמחק', one], ['לא התכוונתי להוסיף את זה', one], ['תורידי את הספר', one],
    ['remove the second one', { which: [2] }], ['not the 2nd', { which: [2] }], ['delete the first and the third', { which: [1, 3] }], ['remove 1 and 3', { which: [1, 3] }],
    ["I didn't mean to add the last one", { which: [-1] }], ['תמחק את השני', { which: [2] }], ['לא את האחרון', { which: [-1] }],
    ['delete all of them', { all: true }], ['remove both', { all: true }], ['תמחקי את כולם', { all: true }], ["I didn't want to add those", { all: true }],
  ]) {
    const { clear, ...said } = readTakeBack(text) || {};
    assert.deepEqual(said, meant, text);
  }
  for (const text of ['remove Dune', 'no', 'no thanks', 'not it', 'not yet', 'take care', 'who has the second one?', "I don't want reminders", 'delete my account', 'Emma', 'thanks', 'לא תודה', '2']) assert.equal(readTakeBack(text), null, text);
});

test('right after adding, one book, several or all go after one yes', async () => {
  const single = chat({ mine: NEW, state: justAdded(1) });
  assert.equal(await single.say("I didn't mean to add that"), "Remove Dune from your shelf? This can't be undone.\nReply yes or no.");
  assert.deepEqual(single.done, []);
  assert.equal(await single.say('yes'), '✓ Dune is off your shelf.');
  assert.deepEqual(single.done, [['remove', 'n1', '', '']]);

  const c = chat({ mine: NEW, state: justAdded() });
  assert.match(await c.say('remove the second one'), /^Remove Emma from your shelf\?/);
  assert.match(await c.say('no'), /leave it as it is/);
  assert.deepEqual(c.done, []);

  const two = chat({ mine: NEW, state: justAdded() });
  assert.equal(await two.say('not that one'), 'Which one?\n1. Dune\n2. Emma\n3. Momo\nReply with a number, or "all".');
  assert.match(await two.say('1 and 3'), /^Remove Dune, Momo from your shelf\?/);
  assert.equal(await two.say('yes'), '✓ Dune, Momo are off your shelf.');
  assert.deepEqual(two.done.map((d) => d[1]), ['n1', 'n3']);

  const all = chat({ mine: NEW, state: justAdded() });
  await all.say('undo');
  assert.match(await all.say('all'), /^Remove Dune, Emma, Momo/);
  const es = chat({ mine: NEW, state: { ...justAdded(), lang: 'es' } });
  assert.match(await es.say('deshacer'), /Dune\n2\. Emma/);
  assert.match(await es.say('todos'), /Dune, Emma, Momo/);
  // A number that isn't there asks again.
  const far = chat({ mine: NEW, state: justAdded() });
  assert.match(await far.say('remove 7'), /^Which one\?/);
});

test('in other words, and a message later, the model says which', async () => {
  const c = chat({ mine: NEW, state: justAdded() });
  await c.say('who has Piranesi');
  assert.match(await c.say('oh, the last book there was never mine', { intent: 'remove', which: [-1] }), /^Remove Momo from/);
  await c.say('no');
  assert.match(await c.say('some of those books are not mine', { intent: 'remove', which: [] }), /^Which one\?\n1\. Dune/);
  // Their other copy of a book they had already isn't the one they mean.
  const copies = chat({ mine: [{ ...NEW[0], id: 'old' }, ...NEW], state: justAdded() });
  await copies.say('remove Dune');
  await copies.say('yes');
  assert.deepEqual(copies.done.map((d) => d[1]), ['n1']);
  // "Undo" a while later isn't about the books.
  const late = chat({ mine: NEW, state: justAdded() });
  await late.say('who has Piranesi');
  assert.doesNotMatch(await late.say('undo'), /Which one|Remove/);
  // Hours later, a book without a title is any book.
  const hours = chat({ mine: NEW, state: { last_added: { ...justAdded().last_added, at: Date.now() - 5 * 3600000 } } });
  assert.equal(await hours.say('I want to remove a book', { intent: 'remove' }), 'Which book? Tell me its title.');
  await hours.say('never mind');
  assert.match(await hours.say('remove all of them'), /^Remove Dune, Emma, Momo/);
  await hours.say('no');
  assert.match(await hours.say('remove the Austen one', { intent: 'remove', title: 'Emma' }), /^Remove Emma from/);
});

test('while photo guesses still wait, undo is about the added books and numbers are about the guesses', async () => {
  const pending = [{ guess: { title: 'Lolly' }, match: { title: 'Lolly' } }];
  const c = chat({ mine: NEW, state: { ...justAdded(1), pending } });
  assert.match(await c.say('undo'), /^Remove Dune/);
  const d = chat({ mine: NEW, state: { ...justAdded(), pending } });
  assert.doesNotMatch(await d.say('skip 1'), /from your shelf/);
  assert.equal(d.state().pending.length, 0);
});

test('a lent book stays, and someone waiting for one is mentioned first', async () => {
  const mine = [{ ...NEW[0], status: 'checked_out' }, NEW[1]];
  const c = chat({ mine, state: justAdded(2), waiting: [{ id: 'r1', book_id: 'n2', title: 'Emma', name: 'Dana Levi' }] });
  assert.equal(await c.say('remove both'), "Remove Emma from your shelf? This can't be undone.\nDana Levi asked to borrow Emma. If you remove it, I'll let them know they can't.\nDune is lent out right now. Tell me when it's back, and then I can do that.\nReply yes or no.");
  await c.say('yes');
  assert.deepEqual(c.done.map((d) => d[1]), ['n2']);
  assert.deepEqual(c.asked, [['r1']]);
});

test('taking back a borrow request they sent, after a yes', async () => {
  const sent = [{ id: 'r1', book_id: 'y1', title: 'Piranesi', name: 'Noa', status: 'pending' }, { id: 'r2', book_id: 'y2', title: 'Holes', name: 'Ann', status: 'approved' }];
  const c = chat({ sent });
  assert.equal(await c.say('cancel my request for Holes', { intent: 'cancel_request', title: 'Holes' }), "Cancel your request to borrow Holes from Ann? I'll let them know.\nReply yes or no.");
  assert.equal(await c.say('no'), "OK, I'll leave it as it is.");
  assert.deepEqual(c.done, []);
  assert.equal(await c.say("I don't need the book anymore", { intent: 'cancel_request' }), 'Which one?\n1. Piranesi (Noa)\n2. Holes (Ann)\nReply with a number.');
  await c.say('1');
  assert.equal(await c.say('yes'), '✓ I cancelled your request for Piranesi and let Noa know.');
  assert.deepEqual(c.done, [['cancel_request', 'y1', '', '']]);
  assert.equal(await c.say('cancel my request for Emma', { intent: 'cancel_request', title: 'Emma' }), "I don't see an open request from you for Emma.");
});

test('cancelling with nothing sent: a request they got, or nothing to cancel', async () => {
  const c = chat({ requests: [{ id: 'r9', book_id: 'b4', title: 'Homo Deus', name: 'Ari', status: 'pending' }] });
  assert.match(await c.say("cancel Ari's request", { intent: 'cancel_request', person: 'Ari' }), /^Tell Ari you can't lend Homo Deus right now\?/);
  assert.match(await chat().say('cancel my request', { intent: 'cancel_request' }), /^You have no open requests\./);
});
