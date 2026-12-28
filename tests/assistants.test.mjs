// Connecting an AI assistant such as Muse, and what it can do once connected: the real
// endpoints, spoken to the way an assistant does (server/assistants.js, server/mcp.js).
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
for (const k of ['TWILIO_ACCOUNT_SID', 'DEPOSITS_ENABLED', 'INVITE_ONLY_SINCE', 'APP_URL']) delete process.env[k];

let tables = {};
let ids = 0;
let emails = [];
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) return true;
  const have = String(row[k] ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('is.')) return have === v.slice(3).replace('null', '');
  if (v.startsWith('ilike.')) return have.toLowerCase().includes(v.slice(6).replaceAll('*', '').toLowerCase());
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.resend.com') { emails.push(body); return json({ id: 'e' }); }
  if (!url.pathname.startsWith('/rest/')) return json({});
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

const { invokeFunction } = await import('../server/client.js');
const { ASSISTANTS, CODE_MS, TOKEN_MS } = await import('../server/assistants.js');
const { DAILY_ASKS } = await import('../server/mcp.js');
const mcp = await import('../api/mcp.js');
const oauth = await import('../api/oauth/[step].js');

const [NOA, DANA, EVE, ZOE] = ['noa', 'dana', 'eve', 'zoe'].map((n) => `${n}@example.com`);
const row = (r) => ({ created_date: '2026-12-01T00:00:00Z', extra: {}, ...r });
beforeEach(() => {
  emails = [];
  const person = (id, email, full_name) => row({ id, email, full_name, role: 'user', phone_number: 'PHONE' });
  const home = (id, owner_email, owner_name) => row({ id, owner_email, owner_name, name: 'Home', address: 'AREA', lat: 32.0801, lng: 34.7801 });
  tables = {
    users: [person('noa', NOA, 'Noa'), person('dana', DANA, 'Dana'), person('eve', EVE, 'Eve'), person('zoe', ZOE, 'Zoe')],
    libraries: [home('l1', DANA, 'Dana'), home('l2', EVE, 'Eve'), home('l3', ZOE, 'Zoe')],
    books: [
      row({ id: 'b1', title: 'Sapiens', author: 'Yuval Noah Harari', status: 'available', library_id: 'l1', owner_email: DANA }),
      row({ id: 'b2', title: 'Les Misérables', author: 'Victor Hugo', status: 'checked_out', library_id: 'l1', owner_email: DANA, borrower_email: ZOE, borrower_name: 'BORROWER', due_date: '2027-02-01' }),
      row({ id: 'b3', title: 'HIDDEN', status: 'personal', library_id: 'l1', owner_email: DANA, extra: { only_me: true } }),
      row({ id: 'b4', title: 'Dune', author: 'Frank Herbert', status: 'available', library_id: 'l2', owner_email: EVE }),
      row({ id: 'b5', title: 'STRANGER', status: 'available', library_id: 'l3', owner_email: ZOE }),
    ],
    connections: [row({ id: 'c1', requester_email: NOA, recipient_email: DANA, status: 'accepted' })],
    lending_groups: [row({ id: 'g1', name: 'Readers', owner_email: EVE })],
    group_memberships: [NOA, EVE].map((user_email, i) => row({ id: `m${i}`, group_id: 'g1', group_name: 'Readers', user_email, user_name: user_email.split('@')[0], role: 'member', status: 'active' })),
  };
});

const VERIFIER = 'v'.repeat(43);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const REDIRECT = ASSISTANTS.muse.redirects[0];
const ASK = { response_type: 'code', client_id: 'muse', redirect_uri: REDIRECT, code_challenge: CHALLENGE, code_challenge_method: 'S256', state: 'xyz', resource: 'https://shelf.is/mcp' };
const as = async (actorEmail, body) => (await invokeFunction('connectAssistant', body, { actorEmail })).data;
const post = (path, body, headers = {}) => new Request(`https://shelf.is${path}`, { method: 'POST', body, headers });
const token = async (fields) => { const r = await oauth.POST(post('/oauth/token', new URLSearchParams(fields))); return { status: r.status, ...(await r.json()) }; };
const newCode = async () => new URL((await as(NOA, { action: 'allow', ask: ASK })).url).searchParams.get('code');
const trade = (code, more = {}) => token({ grant_type: 'authorization_code', code, client_id: 'muse', redirect_uri: REDIRECT, code_verifier: VERIFIER, ...more });
const connect = async () => (await trade(await newCode())).access_token;

const rpc = async (bearer, method, params = {}, id = 1) => {
  const res = await mcp.POST(post('/mcp', JSON.stringify({ jsonrpc: '2.0', id, method, params }), {
    'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
  }));
  const said = await res.text();
  const body = said.startsWith('{') ? said : said.split('\n').find((l) => l.startsWith('data:'))?.slice(5);
  return { status: res.status, headers: res.headers, ...(body ? JSON.parse(body) : {}) };
};
const call = async (bearer, name, args = {}) => {
  const { result } = await rpc(bearer, 'tools/call', { name, arguments: args });
  const said = result.content[0].text;
  return { error: !!result.isError, said, ...(said.startsWith('{') ? JSON.parse(said) : {}) };
};

test('an assistant that only knows the address finds its way in', async () => {
  const refused = await rpc(null, 'initialize');
  assert.equal(refused.status, 401);
  const doc = refused.headers.get('www-authenticate').match(/resource_metadata="([^"]+)"/)[1];
  const resource = await oauth.GET(new Request(doc)).json();
  assert.equal(resource.resource, 'https://shelf.is/mcp');
  const server = await oauth.GET(new Request(`${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  assert.equal(server.issuer, resource.authorization_servers[0]);

  const res = await oauth.POST(post(new URL(server.registration_endpoint).pathname, JSON.stringify({ client_name: 'x', redirect_uris: [REDIRECT] })));
  assert.equal(res.status, 201);
  assert.equal((await res.json()).client_id, 'muse');

  const { url } = await as(NOA, { action: 'allow', ask: ASK });
  assert.ok(url.startsWith(`${REDIRECT}?`));
  const back = new URL(url).searchParams;
  assert.deepEqual([back.get('state'), back.get('iss')], ['xyz', server.issuer]);
  const { access_token, token_type } = await trade(back.get('code'));
  assert.equal(token_type, 'Bearer');

  const hello = await rpc(access_token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Muse', version: '1' } });
  assert.equal(hello.result.serverInfo.name, 'shelf');
  const { tools } = (await rpc(access_token, 'tools/list')).result;
  assert.deepEqual(tools.map((t) => [t.name, t.annotations.readOnlyHint]), [['search_books', true], ['prepare_borrow_request', true], ['send_borrow_request', false]]);
  // Nothing that opens the account is kept as it is.
  assert.ok(!JSON.stringify(tables).includes(access_token) && !JSON.stringify(tables).includes(back.get('code')));
});

test('only known assistants, sent back only to their own address', async () => {
  const warn = console.warn;
  console.warn = () => {};
  for (const redirect_uris of [undefined, [], ['https://evil.example/cb'], [REDIRECT, 'https://evil.example/cb'], [`${REDIRECT}?x=1`], [REDIRECT, ASSISTANTS.claude.redirects[0]]]) {
    assert.equal((await oauth.POST(post('/oauth/register', JSON.stringify({ redirect_uris })))).status, 400);
  }
  console.warn = warn;
  for (const wrong of [{ redirect_uri: 'https://evil.example/cb' }, { client_id: 'nobody' }, { client_id: 'constructor' }, { client_id: 'claude' }, { code_challenge: '' }, { code_challenge_method: 'plain' }, { response_type: 'token' }, { resource: 'https://other.example/mcp' }]) {
    for (const action of ['check', 'allow', 'refuse']) await assert.rejects(as(NOA, { action, ask: { ...ASK, ...wrong } }), /not valid/, JSON.stringify(wrong));
  }
  await assert.rejects(as(NOA, { action: 'allow' }), /not valid/);
  assert.equal(new URL((await as(NOA, { action: 'refuse', ask: ASK })).url).searchParams.get('error'), 'access_denied');
  assert.equal(tables.assistant_links, undefined);
});

test('not for signed-out, disabled or waitlisted people, also after connecting', async () => {
  await assert.rejects(as('', { action: 'allow', ask: ASK }), /Unauthorized/);
  const bearer = await connect();
  const status = async () => (await rpc(bearer, 'tools/list')).status;
  assert.equal(await status(), 200);
  tables.users[0].disabled = true;
  assert.equal(await status(), 401);
  tables.users[0].disabled = false;
  process.env.INVITE_ONLY_SINCE = '2026-11-01T00:00:00Z';
  try {
    assert.equal(await status(), 401);
    await assert.rejects(as(NOA, { action: 'allow', ask: ASK }));
  } finally { delete process.env.INVITE_ONLY_SINCE; }
  assert.equal(await status(), 200);
});

test('each person finds only what they can borrow themselves', async () => {
  const connectAs = async (email) => (await trade(new URL((await as(email, { action: 'allow', ask: ASK })).url).searchParams.get('code'))).access_token;
  const books = async (email) => (await call(await connectAs(email), 'search_books')).books.map((b) => b.title);
  assert.deepEqual(await books(ZOE), []);
  assert.deepEqual(await books(DANA), []);
  assert.deepEqual((await books(NOA)).sort(), ['Dune', 'Les Misérables', 'Sapiens']);
  assert.ok((await call(await connectAs(ZOE), 'prepare_borrow_request', { book_id: 'b1' })).error);
});

test('a code works once, soon, and only for whoever started', async () => {
  const code = await newCode();
  for (const wrong of [{ code_verifier: 'w'.repeat(43) }, { client_id: 'claude' }, { redirect_uri: 'https://evil.example/cb' }, { code: 'nope' }]) assert.equal((await trade(code, wrong)).error, 'invalid_grant');
  assert.equal((await trade(code, { grant_type: 'refresh_token' })).error, 'unsupported_grant_type');
  assert.equal((await trade(code, { code_verifier: '' })).error, 'invalid_request');
  // Two at the same moment: one gets in.
  const both = await Promise.all([trade(code), trade(code)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await trade(code)).error, 'invalid_grant');
  const late = await newCode();
  tables.assistant_links.at(-1).expires_at = new Date(Date.now() - 1).toISOString();
  assert.equal((await trade(late)).error, 'invalid_grant');
  assert.ok(CODE_MS <= 10 * 60 * 1000);
});

test('disconnecting ends it at once, and so do 90 days and connecting again', async () => {
  const first = await connect();
  const second = await connect();
  assert.equal((await rpc(first, 'tools/list')).status, 401);
  const { assistants } = await as(NOA, { action: 'list' });
  assert.deepEqual(assistants.map((a) => a.name), ['Muse']);
  await as(DANA, { action: 'disconnect', id: assistants[0].id });
  assert.equal((await rpc(second, 'tools/list')).status, 200, 'nobody else can end it');
  assert.deepEqual((await as(NOA, { action: 'disconnect', id: assistants[0].id })).assistants, []);
  assert.equal((await rpc(second, 'tools/list')).status, 401);

  const third = await connect();
  const { expires_at } = tables.assistant_links[0];
  assert.ok(Math.abs(new Date(expires_at) - Date.now() - TOKEN_MS) < 5000);
  tables.assistant_links[0].expires_at = new Date(Date.now() - 1).toISOString();
  assert.equal((await rpc(third, 'tools/list')).status, 401);
  assert.equal((await rpc('x'.repeat(43), 'tools/list')).status, 401);
});

test('searching shows what they can borrow, and nothing private', async () => {
  const bearer = await connect();
  const all = await call(bearer, 'search_books');
  assert.deepEqual(all.books.map((b) => [b.title, b.who_has_it, b.group, b.available]), [['Sapiens', 'Dana', undefined, true], ['Dune', 'Eve', 'Readers', true], ['Les Misérables', 'Dana', undefined, false]]);
  for (const word of ['@', 'PHONE', 'AREA', '32.08', 'BORROWER', '2027-02', 'HIDDEN', 'STRANGER']) assert.ok(!all.said.includes(word), word);
  const titles = async (query) => (await call(bearer, 'search_books', { query })).books.map((b) => b.title);
  assert.deepEqual(await titles('sapiens by Harari'), ['Sapiens']);
  assert.deepEqual(await titles('les miserables'), ['Les Misérables']);
  assert.deepEqual(await titles('dana'), ['Sapiens', 'Les Misérables']);
  assert.deepEqual(await titles('stranger'), []);
});

test('a request goes out only after it was prepared, and only once', async () => {
  const bearer = await connect();
  assert.ok((await call(bearer, 'send_borrow_request', { request_id: 'b1' })).error);
  const ready = await call(bearer, 'prepare_borrow_request', { book_id: 'b1' });
  assert.match(ready.show_the_person, /Ask Dana to lend you "Sapiens" by Yuval Noah Harari\?/);
  assert.deepEqual([tables.lending_requests, emails.length], [undefined, 0]);
  const sent = await call(bearer, 'send_borrow_request', { request_id: ready.request_id });
  assert.match(sent.said, /^Sent\. Dana/);
  assert.deepEqual(tables.lending_requests.map((r) => [r.requester_email, r.owner_email, r.book_id, r.status]), [[NOA, DANA, 'b1', 'pending']]);
  assert.ok((await call(bearer, 'send_borrow_request', { request_id: ready.request_id })).error);
  const again = await call(bearer, 'prepare_borrow_request', { book_id: 'b1' });
  assert.match((await call(bearer, 'send_borrow_request', { request_id: again.request_id })).said, /already have a pending request/);
  assert.equal(tables.lending_requests.length, 1);
  // A book from a group.
  const { request_id } = await call(bearer, 'prepare_borrow_request', { book_id: 'b4' });
  assert.match((await call(bearer, 'send_borrow_request', { request_id })).said, /^Sent\. Eve/);
});

test('never for a book they could not borrow themselves, too late, or too often', async () => {
  const bearer = await connect();
  for (const book_id of ['b2', 'b3', 'b5', 'nope']) assert.ok((await call(bearer, 'prepare_borrow_request', { book_id })).error, book_id);
  const link = () => tables.assistant_links.find((l) => l.token_hash);
  let { request_id } = await call(bearer, 'prepare_borrow_request', { book_id: 'b1' });
  link().extra.ask.at -= 16 * 60 * 1000;
  assert.match((await call(bearer, 'send_borrow_request', { request_id })).said, /expired/);
  ({ request_id } = await call(bearer, 'prepare_borrow_request', { book_id: 'b1' }));
  tables.connections[0].status = 'removed';
  assert.match((await call(bearer, 'send_borrow_request', { request_id })).said, /isn't there any more/);
  tables.connections[0].status = 'accepted';
  tables.lending_requests = Array.from({ length: DAILY_ASKS }, (_, i) => row({ id: `r${i}`, requester_email: NOA, requested_date: new Date().toISOString().slice(0, 10), status: 'declined' }));
  assert.match((await call(bearer, 'send_borrow_request', { request_id })).said, /enough requests/);
  assert.equal(tables.lending_requests.length, DAILY_ASKS);
});
