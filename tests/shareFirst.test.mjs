// Before a second book from people who aren't friends, someone with none of their own on Shelf is asked for a photo first.
import './weekday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';

const tables = {};
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String(row[k] ?? row.extra?.[k.replace('extra->>', '')] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host !== 'example.supabase.co') return json({ id: 'e' });
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
setRegistry((await import('../server/registry.js')).handlers);
const { handleMessage } = await import('../server/agent/conversation.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { saysNoBooks } = await import('../server/agent/shareFirst.js');
const { toEnglish } = await import('../server/agent/words.js');
const { REPLIES } = await import('../server/agent/lang.js');

const NOA = 'noa@example.com';
const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const book = (id, owner_email, more = {}) => ({ id, title: `Book ${id}`, status: 'available', owner_email, owner_name: 'Dana', ...more });
function seed({ requests = [], books = [], user = {} } = {}) {
  for (const k of Object.keys(tables)) delete tables[k];
  tables.users = [{ id: 'u1', email: NOA, full_name: 'Noa Levi', extra: {}, ...user }, { id: 'u2', email: 'dana@example.com', full_name: 'Dana', extra: {} }];
  tables.books = [book('b1', 'dana@example.com'), book('b2', 'dana@example.com'), ...books];
  tables.lending_requests = requests.map((r, i) => ({ id: `r${i}`, book_id: 'old', requester_email: NOA, owner_email: 'dana@example.com', created_date: ago(1), ...r }));
}
const ask = async (payload = {}) => {
  try { return (await invokeFunction('requestBook', { book_id: 'b1', ...payload }, { actorEmail: NOA })).data.request.status; } catch (e) { return e.data?.code || e.message; }
};

test('the first request goes out, the second asks for books first', async () => {
  seed();
  assert.equal(await ask(), 'pending');
  tables.lending_requests[0].created_date = ago(0);
  assert.equal(await ask({ book_id: 'b2' }), 'share_first');
  assert.equal(tables.lending_requests.length, 1);
  assert.equal(tables.notifications.length, 1, 'the owner hears nothing about the second');
  assert.ok(JSON.stringify(tables.users[0]).includes('asked_to_share'));
});

test('who is asked, and who is not', async () => {
  for (const [requests, more, expected] of [
    [[{ status: 'lent', created_date: ago(90) }], {}, 'share_first'],
    [[{ status: 'approved', created_date: ago(30) }], {}, 'share_first'],
    [[{ status: 'pending', created_date: ago(8) }], {}, 'pending'], // nobody ever answered
    [[{ status: 'rejected' }, { status: 'cancelled' }], {}, 'pending'],
    [[{ status: 'lent' }], { books: [book('mine', NOA)] }, 'pending'],
    [[{ status: 'lent' }], { user: { extra: { no_books_to_lend: ago(1) } } }, 'pending'],
    [[{ status: 'lent', requester_email: 'someone@example.com' }], {}, 'pending'],
  ]) {
    seed({ requests, ...more });
    assert.equal(await ask(), expected, JSON.stringify([requests, more]));
  }
});

test('friends can always be asked, and their books are not the first one', async () => {
  const friend = (email) => { tables.connections = [{ id: 'c', status: 'accepted', requester_email: NOA, recipient_email: email }]; };
  seed({ requests: [{ status: 'lent', owner_email: 'eve@example.com' }] });
  friend('dana@example.com');
  assert.equal(await ask(), 'pending');
  tables.connections[0].status = 'pending';
  assert.equal(await ask({ book_id: 'b2' }), 'share_first');
  // Asked a friend before: the first from someone else still goes out, the second doesn't.
  seed({ requests: [{ status: 'lent', owner_email: 'eve@example.com' }] });
  friend('eve@example.com');
  assert.equal(await ask(), 'pending');
  tables.lending_requests.at(-1).created_date = ago(0);
  assert.equal(await ask({ book_id: 'b2' }), 'share_first');
  // Someone who shares one shelf with a friend.
  tables.shelf_partners = [{ id: 'p', inviter_email: 'eve@example.com', invitee_email: 'dana@example.com', status: 'accepted' }];
  assert.equal(await ask({ book_id: 'b2' }), 'pending');
});

test('the shelf of whoever they share with counts', async () => {
  seed({ requests: [{ status: 'lent' }], books: [book('ours', 'adam@example.com')] });
  tables.shelf_partners = [{ id: 'p', inviter_email: 'adam@example.com', invitee_email: NOA, status: 'accepted' }];
  assert.equal(await ask(), 'pending');
});

test('someone with no books says so once', async () => {
  seed({ requests: [{ status: 'lent' }] });
  assert.equal(await ask({ no_books: 'yes' }), 'share_first');
  assert.equal(await ask({ no_books: true }), 'pending');
  assert.equal(await ask({ book_id: 'b2' }), 'pending');
});

test('holding the book already: nobody is stopped', async () => {
  seed({ requests: [{ status: 'lent' }] });
  tables.book_stickers = [{ id: 's', code: '7K3M9QZ', book_id: 'b1', extra: { kind: 'home' }, kind: 'home' }];
  assert.equal(await ask({ sticker_code: '7K3M9QZ' }), 'pending');
});

const CATALOGUE = [{ title: 'Dune', author: 'Frank Herbert' }];
function chat({ lang = 'en', intents = {} } = {}) {
  const c = { shelf: [], asked: [], none: false, kinds: [] };
  let state = { lang, updated_at: '2026-12-20T10:00:00Z', asked_waiting: true, invite_nudged: true };
  const deps = {
    lookup: async (qs) => qs.map((q) => { const hit = CATALOGUE.find((b) => b.title === q.title); return hit ? { found: true, ...hit, matches: [hit] } : { found: false, matches: [] }; }),
    addBooks: async (_u, books) => { c.shelf.push(...books); return { added: books, failed: [] }; },
    existingBooks: async () => [...c.shelf],
    findBooks: async (_u, q) => ({ mine: ['Emma', 'Persuasion'].includes(q.title) ? [{ book_id: q.title, title: q.title, author: '', owner: 'Dana', source: 'friend', status: 'available' }] : [], elsewhere: 0 }),
    requestBorrow: async (_u, o) => {
      if (!c.shelf.length && !c.none) throw Object.assign(new Error('first'), { data: { code: 'share_first' } });
      if (c.gone) throw new Error('This book is no longer available to borrow.');
      c.asked.push(o.title);
    },
    saidNoBooks: async () => { c.none = true; },
    classify: async (text) => ({ intent: 'other', title: '', ...intents[text] }),
    record: async (_u, e) => { c.kinds.push(e.kind); },
    loadState: async () => state, saveState: async (_u, s) => { state = s; },
  };
  c.say = async (text) => {
    const { replies } = await handleMessage({ user: { id: 'u1', email: NOA }, text }, deps);
    assert.equal(replies.length, 1, 'one message');
    return replies[0].text ?? replies[0];
  };
  return Object.assign(c, { deps, state: () => state });
}
const TURN = /^Your turn! Send me one photo of your shelf, and I'll ask Dana for Emma as soon as your books are in\. No books to lend\? Text "no books" and I'll ask anyway\.$/;
const want = async (c, title = 'Emma') => { await c.say(`who has ${title}?`); return c.say('yes'); };

test('Dewey keeps the request and sends it when a book of theirs is in', async () => {
  const c = chat();
  assert.match(await want(c), TURN);
  assert.deepEqual(c.asked, []);
  await c.say('thanks!');
  const r = await c.say('Dune');
  assert.match(r, /^✓ Added Dune\.[^]*✓ Asked Dana for Emma\. They'll say yes or no, and you'll hear back\.$/);
  assert.doesNotMatch(r, /Got more|While you wait/);
  assert.deepEqual(c.asked, ['Emma']);
  assert.equal(c.state().share_first, null);
  assert.match(await want(c, 'Persuasion'), /^✓ Asked Dana for Persuasion/);
});

test('two books asked for are both sent, once', async () => {
  const c = chat();
  await want(c); await want(c, 'Persuasion'); await want(c);
  await c.say('Dune');
  assert.deepEqual(c.asked, ['Persuasion', 'Emma']);
});

test('no books: he asks anyway, and "no" drops it', async () => {
  for (const said of ['no books', "I don't have any books to lend", 'אין לי ספרים']) {
    const c = chat();
    await want(c);
    assert.match(await c.say(said), /Dana.*Emma|Emma.*Dana/, said);
    assert.deepEqual(c.asked, ['Emma'], said);
  }
  const own = chat({ intents: { 'I only read e-books these days': { intent: 'no_books' } } });
  await want(own);
  assert.match(await own.say('I only read e-books these days'), /^✓ Asked Dana for Emma/);
  const c = chat();
  await want(c);
  assert.equal(await c.say('no'), "OK, I won't ask.");
  await c.say('add Dune');
  assert.deepEqual(c.asked, []);
  // Said after the first book, it's remembered, so the second isn't held.
  const early = chat();
  assert.equal(await early.say('no books'), 'No problem!');
  assert.match(await want(early), /^✓ Asked Dana/);
});

test('a kept request is dropped after three days, and says when the book is gone', async () => {
  const c = chat();
  await want(c);
  c.state().share_first.at -= 4 * 86400000;
  assert.doesNotMatch(await c.say('Dune'), /Asked Dana/);
  const d = chat();
  await want(d);
  d.gone = true;
  assert.match(await d.say('Dune'), /Emma: Sorry, I couldn't send that: This book is no longer available/);
});

test('the words he tells people to write are read in every language', () => {
  for (const said of ['no books', 'I have no books to share.', "I don’t own any books", 'אין לי ספרים להשאיל']) assert.ok(saysNoBooks(said), said);
  for (const said of ['books', 'no', 'no books by Harari?', 'who has No Books', 'I have books']) assert.ok(!saysNoBooks(said), said);
  for (const [lang, replies] of Object.entries(REPLIES)) {
    const [, reply] = Object.entries(replies).find(([en]) => en.startsWith('Your turn!'));
    const [, word] = reply.replace(/„([^“]*)“/, '"$1"').match(/["“«]\s?([^"”»]+?)\s?["”»]/);
    assert.ok(saysNoBooks(toEnglish(word, lang)?.text || word), `${lang}: ${word}`);
  }
});

test('the button on a wished-for book keeps it too', async () => {
  const rows = { u1: { id: 'u1', email: NOA, agent_state: { lang: 'en', offer: { kind: 'borrow', options: [] } } } };
  const rowsOf = (list) => ({ filter: async () => list });
  const entities = {
    BookWish: { get: async () => ({ id: 'w', user_email: NOA, book_id: 'b1', title: 'Book b1' }), update: async () => {} },
    Connection: { ...rowsOf([{ status: 'accepted', requester_email: NOA, recipient_email: 'dana@example.com' }]), list: async () => [{ status: 'accepted', requester_email: NOA, recipient_email: 'dana@example.com' }] },
    Library: rowsOf([]), GroupMembership: rowsOf([]), ShelfPartner: rowsOf([]), Book: rowsOf([book('b1', 'dana@example.com')]),
    User: { ...rowsOf([{ email: 'dana@example.com', full_name: 'Dana' }]), get: async (id) => rows[id], update: async (id, d) => Object.assign(rows[id], d) },
  };
  const out = await handleAlertReply({ user: { id: 'u1', email: NOA }, contact: { lang: 'en' }, text: '', payload: 'wish:ask:w' }, {
    entities, invoke: async () => { throw Object.assign(new Error('x'), { data: { code: 'share_first' } }); },
  });
  assert.match(out[0], /^Your turn!.*for Book b1 /);
  assert.equal(rows.u1.agent_state.share_first.options[0].book_id, 'b1');
  assert.equal(rows.u1.agent_state.offer, null);
});
