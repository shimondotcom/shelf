// Looking out for a book, suggestions, and answering with an emoji.
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
delete process.env.TWILIO_ACCOUNT_SID;

const tables = {};
const emails = [];
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  if (v === 'is.null') return row[k] == null;
  const have = String(row[k] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const body = init.body ? JSON.parse(init.body) : null;
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(body); return json({ id: 'e' }); }
  const name = url.pathname.split('/').pop();
  const rows = (tables[name] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { pickBooks } = await import('../server/agent/recommend.js');
const { cleanAuthor } = await import('../server/agent/conversation.js');
const { reaction } = await import('../server/agent/react.js');
setRegistry(handlers);

function chat({ mine = [], books = [], alone = false } = {}) {
  let state = {};
  const wishes = [];
  const asked = [];
  const sent = [];
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = s; },
    findBooks: async () => ({ mine, elsewhere: 0 }),
    requestBorrow: async (_u, o) => { asked.push(o.title); },
    availableBooks: async () => ({ total: books.length, books, alone }),
    wishes: async () => wishes,
    addWish: async (_u, w) => { wishes.push({ id: `w${wishes.length}`, ...w }); },
    dropWish: async (id) => { wishes.splice(wishes.findIndex((w) => w.id === id), 1); },
    pickBooks: (text, list, lang) => pickBooks(text, list, lang, { llm: async ({ prompt }) => { sent.push(prompt); return { picks: [{ n: 2, why: 'Dry and very funny' }, { n: 9, why: 'not on the list' }, { n: 2, why: 'again' }] }; } }),
  };
  const say = async (text, c = { intent: 'other' }) => {
    deps.classify = async () => ({ topic: '', title: '', author: '', ...c });
    return (await handleMessage({ user: { id: 'u', email: 'me@example.com' }, text }, deps)).replies;
  };
  return { say, wishes, asked, sent };
}

test('a book nobody has can be looked out for', async () => {
  const c = chat();
  assert.deepEqual(await c.say('anyone have Dune?'), ['None of your friends or groups has Dune yet. Want me to tell you when one of them does?']);
  assert.deepEqual(await c.say('yes please'), ["✓ I'll tell you when someone you know has Dune."]);
  assert.deepEqual(c.wishes.map((w) => w.title), ['Dune']);
  await c.say('anyone have Emma?');
  assert.deepEqual(await c.say('no'), ['👍']);
  assert.deepEqual(await c.say('tell me when someone adds Emma', { intent: 'wish', title: 'Emma' }), ["✓ I'll tell you when someone you know has Emma."]);
  assert.deepEqual(await c.say('what are you looking for for me', { intent: 'my_wishes' }), ["Books you want to read:\n• Dune\n• Emma"]);
  assert.deepEqual(await c.say('stop looking for dune', { intent: 'forget_wish', title: 'Dune' }), ["OK, I'm not looking out for Dune anymore."]);
  assert.deepEqual(c.wishes.map((w) => w.title), ['Emma']);
});

test('a wish for a book a friend already has offers to borrow it', async () => {
  const c = chat({ mine: [{ book_id: 'b', title: 'Dune', owner: 'Sam', source: 'friend', status: 'available' }] });
  assert.match((await c.say('tell me when someone adds Dune', { intent: 'wish', title: 'Dune' }))[0], /Sam has Dune\. Want me to ask/);
  assert.equal(c.wishes.length, 0);
});

test('suggestions come from what they can borrow, and the model never sees whose it is', async () => {
  const books = [{ book_id: 'b1', title: 'Dune', author: 'Frank Herbert', owner: 'Samantha' }, { book_id: 'b2', title: 'Emma: A Novel', author: 'Jane Austen', owner: 'Samantha', cover: 'c' }];
  const c = chat({ books });
  assert.deepEqual(await c.say("I'm looking for something funny", { intent: 'recommend' }),
    ["📚 From people you know:\n1. Emma by Jane Austen (Samantha): Dry and very funny\nReply with a number and I'll ask to borrow it."]);
  assert.match(c.sent[0], /Emma: A Novel by Jane Austen/);
  assert.doesNotMatch(c.sent[0], /Samantha|b2/);
  assert.match((await c.say('1'))[0].text, /Asked Samantha for Emma/);
  assert.deepEqual(c.asked, ['Emma: A Novel']);
  assert.match((await chat({ alone: true }).say('what should I read next', { intent: 'recommend' }))[0], /not connected to anyone yet/);
  // A title that starts like a vague ask is still a title.
  const s = chat({ mine: [{ book_id: 'b', title: 'Something Happened', owner: 'Sam', source: 'friend', status: 'available' }] });
  assert.match((await s.say('anyone have Something Happened?', { intent: 'find_book', title: 'Something Happened' }))[0], /Sam has Something Happened/);
});

test('some messages are answered with only an emoji', async () => {
  for (const [text, emoji] of [['thanks!', '❤️'], ['Thank you so much', '❤️'], ['❤️', '❤️'], ['תודה רבה', '❤️'], ['📚📚', '📚'], ['wow', '😍'], ['I love it!', '😍'], ['ok', '👍'], ['👍🏽', '👍'],
    ['Wonder', null], ['Beloved', null], ['yes', null], ['thanks for nothing', null], ['Love in the Time of Cholera', null]]) assert.equal(reaction(text), emoji, text);
  const c = chat();
  assert.deepEqual(await c.say('thanks'), ['❤️']);
  assert.deepEqual(await c.say('gracias'), ['❤️']);
  assert.deepEqual(await c.say('you have been amazing today dewey', { intent: 'thanks' }), ['😍']);
});

test('the daily look tells each person once, and only about books they can borrow', async () => {
  Object.assign(tables, {
    users: [{ id: 'u1', email: 'dana@example.com', full_name: 'Dana' }, { id: 'u2', email: 'noa@example.com', full_name: 'Noa' }],
    book_wishes: [
      { id: 'w1', user_email: 'dana@example.com', title: 'Dune', author: '', found_at: null },
      { id: 'w2', user_email: 'dana@example.com', title: 'Emma', author: '', found_at: null },
      { id: 'w3', user_email: 'dana@example.com', title: 'Piranesi', author: '', found_at: null },
    ],
    books: [
      { id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'available', owner_email: 'noa@example.com' }, // the name comes from the profile
      { id: 'b2', title: 'Emma', status: 'personal', owner_email: 'noa@example.com', owner_name: 'Noa' }, // kept to themselves
      { id: 'b3', title: 'Piranesi', status: 'available', owner_email: 'stranger@example.com', owner_name: 'Eve' },
    ],
    connections: [{ id: 'c1', status: 'accepted', requester_email: 'dana@example.com', recipient_email: 'noa@example.com' }],
    group_memberships: [],
  });
  const run = async () => (await invokeFunction('sendWishAlerts', {})).data;
  assert.deepEqual(await run(), { told: 1, street: 0, waiting: 3 });
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, 'dana@example.com');
  assert.equal(emails[0].subject, 'Noa has "Dune" to lend');
  assert.deepEqual(await run(), { told: 0, street: 0, waiting: 2 });
  assert.equal(emails.length, 1);
});

test('the button asks for the book, only for the person who wished', async () => {
  const calls = [];
  const wish = { id: 'w1', user_email: 'dana@example.com', title: 'Dune', book_id: 'b1' };
  const entities = {
    BookWish: { get: async () => wish, update: async (_id, p) => Object.assign(wish, p) },
    Library: { filter: async () => [] },
    Connection: Object.fromEntries(['filter', 'list'].map((k) => [k, async () => [{ status: 'accepted', requester_email: 'dana@example.com', recipient_email: 'noa@example.com' }]])),
    GroupMembership: { filter: async () => [] },
    User: { filter: async () => tables.users },
    Book: { filter: async () => tables.books.filter((b) => b.owner_email === 'noa@example.com') },
  };
  const tap = (email) => handleAlertReply({ user: { email, full_name: 'Dana' }, contact: { lang: 'en' }, text: 'Ask to borrow', payload: 'wish:ask:w1' },
    { entities, invoke: async (name, body) => { calls.push([name, body.book_id, body.borrower_email]); return { data: {} }; } });
  assert.match((await tap('eve@example.com'))[0], /can't find/);
  assert.match((await tap('dana@example.com'))[0], /Asked Noa for Dune/);
  assert.deepEqual(calls, [['requestBook', 'b1', 'dana@example.com']]);
  tables.books[0].status = 'checked_out';
  wish.found_at = 'x';
  assert.match((await tap('dana@example.com'))[0], /isn't free anymore/);
  assert.equal(wish.found_at, null);
});

test('authors read as a person would write them', () => {
  for (const [from, to] of [['Gladwell, Malcolm', 'Malcolm Gladwell'], [' Henry Kissinger (Author)', 'Henry Kissinger'], ['George, Michael; Maxey, John', 'Michael George'],
    ['Jane Austen', 'Jane Austen'], ['Terry Pratchett, Neil Gaiman', 'Terry Pratchett, Neil Gaiman'], ['Henry Louis Gates, Jr.', 'Henry Louis Gates, Jr.']]) assert.equal(cleanAuthor(from), to);
});

test('a star is for the title, whoever has it, but not for another book', async () => {
  const { sortWants } = await import('../src/lib/wants.js');
  const books = [
    { id: 'a', title: 'Sapiens: A Brief History of Humankind', author: 'Yuval Noah Harari' }, { id: 'b', title: 'Sapiens', author: 'Harari, Yuval Noah' },
    { id: 'c', title: 'Star Wars: Heir to the Empire', author: 'Timothy Zahn' }, { id: 'd', title: 'Star Wars: Dark Force Rising', author: 'Timothy Zahn' },
    { id: 'e', title: 'Emma', author: 'Jane Austen' }, { id: 'f', title: 'Emma', author: 'Alexander McCall Smith' }, { id: 'g', title: 'דיונה', author: '' },
  ];
  const on = (wish) => [...sortWants([{ id: 'w', ...wish }], books).ids].join('');
  assert.equal(on({ title: 'Sapiens', author: 'Yuval Noah Harari' }), 'ab');
  assert.equal(on({ book_id: 'c', title: books[2].title, author: 'Timothy Zahn' }), 'c');
  assert.equal(on({ title: 'Emma', author: 'Jane Austen' }), 'e');
  assert.equal(on({ title: 'emma', author: '' }), 'ef');
  assert.equal(on({ title: 'דיונה', author: '' }), 'g');
  assert.deepEqual(sortWants([{ id: 'w', title: 'Dune' }], books).missing.map((w) => w.id), ['w']);
});

test('a starred book is only news once it was lent out and is back, and leaves the list when borrowed', async () => {
  const wish = { id: 's1', user_email: 'dana@example.com', title: 'Dune', author: 'Frank Herbert', book_id: 'b1', found_at: '2026-12-01', extra: { starred: true } };
  const dune = { id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'available', owner_email: 'noa@example.com' };
  Object.assign(tables, { book_wishes: [wish], books: [dune], waitlist: [] });
  const before = emails.length;
  const told = async () => (await invokeFunction('sendWishAlerts', {})).data.told;
  assert.equal(await told(), 0); // free when they starred it
  Object.assign(dune, { status: 'checked_out', borrower_email: 'someone@example.com' });
  assert.equal(await told(), 0);
  assert.equal(wish.found_at, null);
  Object.assign(dune, { status: 'available', borrower_email: null });
  assert.equal(await told(), 1);
  assert.equal(await told(), 0);
  assert.equal(emails.length, before + 1);
  // On its waitlist, they hear from there.
  wish.found_at = null;
  tables.waitlist.push({ id: 'wl', book_id: 'b1', email: 'dana@example.com' });
  assert.equal(await told(), 0);
  assert.ok(wish.found_at);
  Object.assign(dune, { status: 'checked_out', borrower_email: 'dana@example.com' });
  await told();
  assert.deepEqual(tables.book_wishes, []);
});
