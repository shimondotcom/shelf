// One shelf for two (functions/shared/household.ts): Noa and Ari are married, Dana is Noa's
// friend, Sam is Ari's, and Zoe knows nobody.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
for (const k of ['RESEND_API_KEY', 'TWILIO_ACCOUNT_SID', 'DEPOSITS_ENABLED', 'INVITE_ONLY_SINCE']) delete process.env[k];

const [NOA, ARI, DANA, SAM, ZOE] = ['noa', 'ari', 'dana', 'sam', 'zoe'].map((n) => `${n}@example.com`);
let tables = {};
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  if (k === 'or') return [...v.matchAll(/(\w+)\.eq\."?([^",()]+)"?/g)].some(([, col, value]) => row[col] === value);
  const have = String((k.startsWith('extra->>') ? row.extra?.[k.slice(8)] : row[k]) ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('is.')) return have === v.slice(3).replace('null', '');
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (!url.pathname.startsWith('/rest/')) return json({});
  const body = init.body ? JSON.parse(init.body) : null;
  const name = url.pathname.split('/').pop();
  const rows = (tables[name] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), extra: {}, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { jointName } = await import('../server/shared/household.js');
setRegistry(handlers);

beforeEach(() => {
  const now = new Date().toISOString();
  const row = (r) => ({ created_date: now, updated_date: now, extra: {}, ...r });
  const friends = (id, a, b) => row({ id, requester_email: a, requester_name: a.split('@')[0], recipient_email: b, recipient_name: b.split('@')[0], status: 'accepted' });
  tables = {
    users: [['noa', 'Noa Levi'], ['ari', 'Ari Levi'], ['dana', 'Dana'], ['sam', 'Sam'], ['zoe', 'Zoe']].map(([id, full_name]) => row({ id, email: `${id}@example.com`, full_name, username: id, role: 'user' })),
    libraries: ['noa', 'ari'].map((id) => row({ id: `l-${id}`, name: 'Home', slug: 'home', owner_email: `${id}@example.com`, owner_name: id })),
    books: [
      row({ id: 'dune', title: 'Dune', status: 'available', library_id: 'l-noa', owner_email: NOA }),
      row({ id: 'secret', title: 'Secret', status: 'personal', library_id: 'l-noa', owner_email: NOA, extra: { only_me: true } }),
      row({ id: 'emma', title: 'Emma', status: 'available', library_id: 'l-ari', owner_email: ARI }),
    ],
    connections: [friends('noa-ari', NOA, ARI), friends('noa-dana', NOA, DANA), friends('ari-sam', ARI, SAM)],
    shelf_partners: [], lending_requests: [], notifications: [],
  };
});

const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
const share = (who, action, id) => as(who, 'shelfPartner', { action, id });
const titles = async (who) => (await as(who, 'getFriendBooks')).books.map((b) => b.title).sort();
const book = (id) => tables.books.find((b) => b.id === id);
const told = (email, type) => tables.notifications.filter((n) => n.recipient_email === email && n.type === type).length;
async function together() {
  await share(NOA, 'invite', 'noa-ari');
  return share(ARI, 'accept', (await share(ARI)).received[0].id);
}

test('nothing is shared before a yes, and afterwards friends of either see the books of both', async () => {
  const asked = await share(NOA, 'invite', 'noa-ari');
  assert.equal(asked.sent.name, 'Ari Levi');
  assert.equal(told(ARI, 'shelf_invite'), 1);
  assert.deepEqual([await titles(DANA), await titles(SAM)], [['Dune'], ['Emma']]);

  const { received } = await share(ARI);
  assert.deepEqual(received.map((r) => r.name), ['Noa Levi']);
  await assert.rejects(share(ZOE, 'accept', received[0].id), /no longer there/);
  await assert.rejects(share(NOA, 'accept', received[0].id), /no longer there/); // not by whoever asked

  assert.equal((await share(ARI, 'accept', received[0].id)).partner.name, 'Noa Levi');
  assert.equal(told(NOA, 'shelf_joined'), 1);
  assert.deepEqual([await titles(DANA), await titles(SAM), await titles(ZOE)], [['Dune', 'Emma'], ['Dune', 'Emma'], []]);
  // Their own shelf isn't something to borrow from, and nobody gets the hidden book.
  assert.deepEqual([await titles(NOA), await titles(ARI)], [[], []]);
});

test('only friends can be asked, whoever asked is not told about a no, and a shelf is for two', async () => {
  await assert.rejects(share(ZOE, 'invite', 'noa-ari'), /only share your shelf with a friend/);
  await share(NOA, 'invite', 'noa-ari');
  await share(ARI, 'decline', (await share(ARI)).received[0].id);
  assert.equal((await share(NOA)).sent.name, 'Ari Levi');
  await share(NOA, 'invite', 'noa-ari');
  assert.equal(told(ARI, 'shelf_invite'), 1); // asking again doesn't pester them
  assert.deepEqual((await share(ARI)).received, []);

  tables.shelf_partners = [];
  await together();
  await assert.rejects(share(DANA, 'invite', 'noa-dana'), /already shares a shelf/);
});

test('both hear about a request, and whoever says yes runs that loan', async () => {
  await together();
  const { request } = await as(SAM, 'requestBook', { book_id: 'dune', borrower_name: 'Sam' });
  assert.equal(request.owner_name, 'Ari & Noa Levi');
  assert.deepEqual([told(NOA, 'borrow_requested'), told(ARI, 'borrow_requested')], [1, 1]);
  await assert.rejects(as(DANA, 'respondLendingRequest', { request_id: request.id, action: 'approve' }));
  await assert.rejects(as(ARI, 'requestBook', { book_id: 'dune', borrower_name: 'Ari' }), /already on your shelf/);

  await as(ARI, 'respondLendingRequest', { request_id: request.id, action: 'approve' });
  assert.equal(tables.lending_requests[0].owner_email, ARI);
  await as(ARI, 'lendBook', { book_id: 'dune', borrower_name: 'Sam', borrower_email: SAM, due_date: '2027-03-01' });
  assert.deepEqual([book('dune').status, book('dune').owner_email, book('dune').lent_by_email], ['checked_out', NOA, ARI]);
  await assert.rejects(as(ZOE, 'lendBook', { book_id: 'emma', borrower_name: 'Zoe', borrower_email: ZOE }));
});

test('after they stop, each has their own books and their own loans again', async () => {
  await together();
  await as(ARI, 'lendBook', { book_id: 'dune', borrower_name: 'Sam', borrower_email: SAM, due_date: '2027-03-01' });
  assert.equal((await share(ARI, 'stop')).partner, null);
  assert.equal(told(NOA, 'shelf_ended'), 1);
  assert.equal(book('dune').lent_by_email, null);
  assert.deepEqual([book('dune').owner_email, book('emma').owner_email, book('dune').status], [NOA, ARI, 'checked_out']);
  assert.deepEqual(await titles(DANA), ['Dune']);
  await assert.rejects(as(ARI, 'deleteBook', { book_id: 'dune' }));
});

test('the hidden book stays with whoever hid it', async () => {
  await together();
  for (const name of ['lendBook', 'deleteBook', 'markBookAvailable']) await assert.rejects(as(ARI, name, { book_id: 'secret', borrower_name: 'Sam', borrower_email: SAM }), undefined, name);
  assert.equal(book('secret').status, 'personal');
});

test('a couple is called by both names', () => {
  assert.equal(jointName('Ari Levi', 'Noa Levi'), 'Ari & Noa Levi');
  assert.equal(jointName('Ari Levi', 'Noa Cohen'), 'Ari Levi & Noa Cohen');
  assert.equal(jointName('Ari', ''), 'Ari');
});

test('Dewey explains a shared shelf: what it does and where to find it', async () => {
  let state = {};
  let now = { partner: null, sent: null, received: [], twins: [] };
  const did = [];
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = s; }, record: async () => {},
    classify: async () => ({ intent: 'about_sharing', person: '' }),
    myBooks: async () => [], contacts: async () => [], findBooks: async () => ({ mine: [], elsewhere: 0 }),
    shelfSharing: async () => now, changeSharing: async (...a) => { did.push(a); },
  };
  const ask = async (text, lang = 'en') => (await handleMessage({ user: { id: 'noa', email: NOA, lang }, text }, deps)).replies.join('\n');
  const how = 'My wife and I both use Shelf, how does sharing one shelf work?';
  assert.match(await ask(how), /either of you could add, lend.*Hidden books.*"share my shelf with".*three dots, then "Share with someone at home"/s);
  assert.match(await ask('איך עובד מדף משותף עם אשתי?', 'he'), /שלוש הנקודות/);
  now = { ...now, sent: { name: 'Ari Levi' } };
  assert.match(await ask(how), /You asked Ari Levi to share a shelf/);
  now = { ...now, sent: null, partner: { name: 'Ari Levi' } };
  assert.match(await ask('Where do I find our shared shelf?'), /You share one shelf with Ari Levi.*whoever says yes.*"Shared with Ari Levi" under the title/s);
  now = { ...now, partner: null, received: [{ id: 'x1', name: 'Ari Levi' }] };
  assert.match(await ask(how), /Ari Levi wants to share one shelf with you/);
  assert.deepEqual(did, []);
});

test('Dewey says what sharing means, and asks only after a yes', async () => {
  const user = { id: 'noa', email: NOA, lang: 'en' };
  let state = {};
  const did = [];
  let now = { partner: null, sent: null, received: [], twins: [] };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = s; }, record: async () => {},
    classify: async (text) => ({ intent: /stop/i.test(text) ? 'stop_sharing' : 'share_shelf', person: 'Ari' }),
    myBooks: async () => [], contacts: async () => [{ id: 'noa-ari', name: 'Ari Levi', friend: true, joined: true }],
    findBooks: async () => ({ mine: [], elsewhere: 0 }),
    shelfSharing: async () => now,
    changeSharing: async (_u, action, id) => { did.push([action, id]); return { ...now, result: 'sent', name: 'Ari Levi' }; },
  };
  const say = async (text) => (await handleMessage({ user, text }, deps)).replies.join('\n');
  assert.match(await say('I want my husband Ari to share my library'), /Ask Ari Levi to share one shelf.*Friends and groups of either of you.*Reply yes or no/s);
  assert.deepEqual(did, []);
  assert.match(await say('yes'), /I asked Ari Levi/);
  assert.deepEqual(did, [['invite', 'noa-ari']]);

  now = { ...now, partner: { name: 'Ari Levi' } };
  assert.match(await say('stop sharing my shelf with Ari'), /Each of you keeps the books you added/);
  assert.match(await say('no'), /leave it as it is/);
  assert.equal(did.length, 1);
  await say('stop sharing my shelf with Ari');
  await say('yes');
  assert.deepEqual(did[1], ['stop', undefined]);
});
