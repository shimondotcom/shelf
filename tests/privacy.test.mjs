// Nobody gets another person's private details (Shimon, December 2026: "make sure no other
// regular users ever get information for another user"). Calls everything a browser can call,
// as a stranger, someone in the same group and a borrower, and looks through the answers.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
for (const k of ['TWILIO_ACCOUNT_SID', 'DEPOSITS_ENABLED', 'INVITE_ONLY_SINCE']) delete process.env[k];

let tables = {};
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  // or=(a.eq."x",b.eq."x"), as the lookup of a shared shelf asks
  if (k === 'or') return [...v.matchAll(/(\w+)\.eq\."?([^",()]+)"?/g)].some(([, col, value]) => row[col] === value);
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const have = String((k.startsWith('extra->>') ? row.extra?.[k.slice(8)] : row[k]) ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('is.')) return have === v.slice(3).replace('null', '');
  if (v.startsWith('ilike.')) return have.toLowerCase().includes(v.slice(6).replaceAll('*', '').toLowerCase());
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
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
const { INTERNAL_ONLY } = await import('../server/access.js');
const { SCHEMA } = await import('../lib/schema.js');
const { createEntities } = await import('../lib/entities.js');
setRegistry(handlers);

// Noa lends to Dana, a friend, and runs a group Eve is in too. Zoe knows nobody.
const [NOA, DANA, EVE, ZOE] = ['noa', 'dana', 'eve', 'zoe'].map((n) => `${n}@example.com`);
const DAY = 86400000;
let seed = () => {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const row = (r) => ({ created_date: now, updated_date: now, extra: {}, ...r });
  const person = (id, email, full_name) => row({ id, email, full_name, username: id, role: 'user', phone_number: `+97250000000${id.length}${id}`, extra: { dewey_code: `CODE${id}`, pickup_place: `PLACE-${id}` } });
  const member = (id, user_email, user_name, role = 'member') => row({ id, group_id: 'g1', group_name: 'Readers', user_email, user_name, role, status: 'active', invited_by_email: NOA, created_by: NOA, extra: { board: { book: false } } });
  tables = JSON.parse(JSON.stringify({
    users: [person('noa', NOA, 'Noa'), person('dana', DANA, 'Dana'), person('eve', EVE, 'Eve'), person('zoe', ZOE, 'Zoe')],
    libraries: [
      row({ id: 'l1', name: 'Home', slug: 'home', owner_email: NOA, owner_name: 'Noa', owner_username: 'noa', address: 'AREA-noa', lat: 32.9871, lng: 34.1231 }),
      row({ id: 'l2', name: 'Home', slug: 'home', owner_email: DANA, owner_name: 'Dana', owner_username: 'dana', address: 'AREA-dana', lat: 32.9872, lng: 34.1232 }),
      row({ id: 'l3', name: 'Home', slug: 'home', owner_email: EVE, owner_name: 'Eve', owner_username: 'eve', address: 'AREA-eve', lat: 32.9873, lng: 34.1233 }),
    ],
    books: [
      row({ id: 'b1', title: 'Dune', status: 'available', library_id: 'l1', owner_email: NOA, created_by: NOA, personal_rating: 4.375 }),
      row({ id: 'b2', title: 'Emma', status: 'checked_out', library_id: 'l1', owner_email: NOA, borrower_email: DANA, borrower_name: 'Borrower-Dana', due_date: '2027-02-01' }),
      row({ id: 'b3', title: 'HIDDEN-BOOK', status: 'personal', library_id: 'l1', owner_email: NOA, extra: { only_me: true } }),
    ],
    connections: [row({ id: 'c1', requester_email: NOA, requester_name: 'Noa', recipient_email: DANA, recipient_name: 'Dana', status: 'accepted', created_by: NOA })],
    lending_groups: [row({ id: 'g1', name: 'Readers', owner_email: NOA, owner_name: 'Noa', join_token: 'JOIN-SECRET', join_link_active: true, extra: {} })],
    group_memberships: [member('m1', NOA, 'Noa', 'admin'), member('m2', DANA, 'Dana'), member('m3', EVE, 'Eve')],
    group_join_requests: [row({ id: 'j1', group_id: 'g1', requester_email: 'asker@example.com', requester_name: 'Asker', message: 'ASK-TEXT', status: 'pending' })],
    group_invitations: [row({ id: 'i1', group_id: 'g1', invited_email: 'invited@example.com', invited_by_email: NOA, token: 'INVITE-SECRET', status: 'pending' })],
    lending_requests: [row({ id: 'r1', book_id: 'b2', book_title: 'Emma', library_id: 'l1', requester_email: DANA, requester_name: 'Dana', requester_phone: 'PHONE-dana', owner_email: NOA, owner_name: 'Noa', status: 'approved', created_by: DANA, extra: { handover: { how: 'pickup', by: 'lender', text: 'DOOR-CODE', at: now } } })],
    lending_history: [
      row({ id: 'h1', book_id: 'b2', book_title: 'Emma', library_id: 'l1', borrower_email: DANA, borrower_name: 'Borrower-Dana', status: 'out', checked_out_date: today, created_by: NOA }),
      row({ id: 'h2', book_id: 'b1', book_title: 'Dune', library_id: 'l1', borrower_email: DANA, borrower_name: 'Borrower-Dana', status: 'returned_on_time', checked_out_date: today, returned_date: today, created_by: NOA }),
    ],
    reviews: [row({ id: 'v1', lending_history_id: 'h2', reviewer_email: NOA, reviewer_name: 'Noa', reviewee_email: DANA, reviewee_name: 'Dana', rating: 5, comment: 'REVIEW-TEXT' })],
    waitlist: [row({ id: 'w1', book_id: 'b2', library_id: 'l1', email: 'waiting@example.com', name: 'WAITER', notified: false })],
    notifications: [row({ id: 'n1', recipient_email: NOA, title: 'NOTICE-noa', message: 'NOTICE-noa', borrower_email: DANA })],
    extension_requests: [], guest_loans: [row({ id: 'gl', book_id: 'b2', owner_email: NOA, owner_name: 'Noa', guest_email: 'guest@example.com', confirm_token: 'GUEST-SECRET', status: 'invited', extra: { claim_code: 'LOAN-SECRETX2', guest_phone: 'PHONE-guest' } })],
    reading: [row({ id: 'rd', user_email: NOA, title: 'READING-noa', page: 4242, pages: 5000, status: 'reading', read_at: now, log: [{ day: new Date(Date.now() - DAY).toISOString().slice(0, 10), page: 4240, from: 4200 }] })],
    book_stickers: [row({ id: 's1', code: '7K3M9QX', kind: 'home', book_id: 'b2' }), row({ id: 's3', code: '7K3M9QZ', kind: 'home', book_id: 'b3' })],
    sticker_finds: [row({ id: 'f1', sticker_id: 's1', owner_email: NOA, place: 'else', message: 'FIND-TEXT', contact: 'FIND-CONTACT', status: 'open' })],
    bookcase_reports: [row({ id: 'br', bookcase_id: 's1', kind: 'gone', reporter_email: 'reporter@example.com', reason: 'REPORT-TEXT', status: 'waiting' })],
    known_people: [row({ id: 'k', user_email: NOA, person_email: DANA, known: false })],
    deposits: [row({ id: 'd1', lender_email: NOA, borrower_email: DANA, status: 'released', amount: 777 })],
    whatsapp_links: [row({ id: 'wl', user_email: NOA, phone: '+972509998877' })],
    whatsapp_contacts: [], dewey_events: [row({ id: 'de', user_email: NOA, text: 'CHAT-noa', reply: 'CHAT-noa' })], book_wishes: [row({ id: 'bw', user_email: NOA, title: 'WISH-noa' })],
  }));
};
beforeEach(() => seed());

const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
// What nobody but the people involved may get.
// The homes are at sea, where no street bookcase (getBookcases) can be.
const PRIVATE = ['DOOR-CODE', 'PLACE-', 'PHONE-', '+97250', '+972509998877', '32.987', '34.123', 'HIDDEN-BOOK', 'READING-noa', '4242', '4.375', 'JOIN-SECRET', 'INVITE-SECRET', 'GUEST-SECRET', 'LOAN-SECRETX2',
  'REVIEW-TEXT', 'REPORT-TEXT', 'WAITER', 'NOTICE-', 'FIND-', 'ASK-TEXT', 'CHAT-', 'WISH-', 'CODEnoa', 'CODEdana', 'Borrower-Dana', 'AREA-'];
const OTHERS = ['asker', 'invited', 'waiting', 'guest', 'reporter'].map((n) => `${n}@example.com`);
// Without the times of day, or 12:00:34.123Z would look like Noa's longitude.
const leaks = (answer, words) => {
  const text = JSON.stringify(answer ?? null).replace(/T\d\d:\d\d:\d\d\.\d{3}Z/g, 'T');
  return words.filter((w) => text.includes(w));
};

// Every id there is, under every name a function might take it by.
const IDS = { book_id: 'b1', group_id: 'g1', membership_id: 'm1', member_id: 'm1', request_id: 'r1', lending_request_id: 'r1', library_id: 'l1', user_id: 'noa', connection_id: 'c1', deposit_id: 'd1', lending_history_id: 'h2', invitation_id: 'i1', notification_id: 'n1', waitlist_id: 'w1', guest_loan_id: 'gl', username: 'noa', slug: 'home', rating: 5, due_date: '2027-03-01', requested_due_date: '2027-03-01' };
const BODIES = [
  {}, IDS, { ...IDS, group_id: undefined },
  { ...IDS, book_id: 'b2', id: 'b2' }, { ...IDS, book_id: 'b3', id: 'b3' },
  ...['plan', 'request', 'approve', 'accept', 'agree', 'clap', 'join', 'remove', 'promote', 'update', 'get', 'returned'].map((action) => ({ ...IDS, action })),
  ...['open', 'found', 'claim', 'release', 'borrow', 'give_away', 'answer'].flatMap((action) => ['7K3M9QX', '7K3M9QZ'].map((code) => ({ code, action, find_id: 'f1', title: 'Dune', message: 'Hello' }))),
  { ...IDS, email: NOA, recipient_email: NOA, borrower_email: NOA, request_id: 'j1' },
];
const CALLABLE = Object.keys(handlers).filter((n) => !INTERNAL_ONLY.has(n) && !n.startsWith('_'));
async function everyAnswer(actor, look) {
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const name of CALLABLE) for (const body of BODIES) {
      seed();
      const answer = await as(actor, name, body).catch((e) => ({ refused: e.message, data: e.data }));
      look(name, body, answer);
    }
  } finally { console.error = quiet; }
}

test('a stranger gets nothing private from anything the browser can call', async () => {
  assert.ok(CALLABLE.length > 40);
  await everyAnswer(ZOE, (name, body, answer) => {
    // They may type an address themselves; getting it back tells them nothing.
    const typed = JSON.stringify(body).includes(NOA) ? [] : [NOA];
    assert.deepEqual(leaks(answer, [...PRIVATE, ...OTHERS, ...typed, DANA, EVE]), [], `${name} ${JSON.stringify(body)}`);
  });
});

test('signed out, neither', async () => {
  await everyAnswer('', (name, body, answer) => {
    const typed = JSON.stringify(body).includes(NOA) ? [] : [NOA];
    assert.deepEqual(leaks(answer, [...PRIVATE, ...OTHERS, ...typed, DANA, EVE]), [], `${name} ${JSON.stringify(body)}`);
  });
});

test('someone in the same group sees names and books, nothing else', async () => {
  await everyAnswer(EVE, (name, body, answer) => {
    const typed = JSON.stringify(body).includes(NOA) ? [] : [NOA];
    const own = PRIVATE.filter((w) => !(w === 'AREA-' || w === 'PLACE-' || w === '+97250'));
    // The map opens around their own neighborhood, so its middle isn't a secret from them.
    const seen = name === 'nearbyShelves' && answer ? { ...answer, at: null } : answer;
    assert.deepEqual(leaks(seen, [...own, ...OTHERS, ...typed, DANA, 'AREA-noa', 'AREA-dana', 'PLACE-noa', 'PLACE-dana']), [], `${name} ${JSON.stringify(body)}`);
  });
  seed();
  const group = await as(EVE, 'getGroupDetail', { group_id: 'g1' });
  assert.deepEqual(group.members.map((m) => [m.user_name, m.user_email]), [['Noa', ''], ['Dana', ''], ['Eve', EVE]]);
  assert.deepEqual(group.books.map((b) => [b.title, b.owner_name, b.mine]), [['Dune', 'Noa', false], ['Emma', 'Noa', false]]);
  const { books } = await as(EVE, 'getFriendBooks');
  assert.deepEqual(books.map((b) => [b.title, b.ownerName, 'owner_email' in b]), [['Dune', 'Noa', false], ['Emma', 'Noa', false]]);
});

test('sharing nearby shows a stranger the area and initials, never a name or anything that leads to one', async () => {
  const seedAlone = seed;
  seed = () => { seedAlone(); tables.users[0].extra.share_nearby = true; tables.libraries.push({ id: 'l4', owner_email: ZOE, owner_name: 'Zoe', address: 'AREA-zoe', lat: 32.99, lng: 34.12, extra: {} }); };
  try {
    seed();
    const id = '32.9871,34.1231';
    const map = await as(ZOE, 'nearbyShelves', {});
    assert.deepEqual(map.circles.map((c) => [c.area, c.shelves]), [['AREA-noa', [{ who: 'A reader near you', books: 2 }]]]);
    const answers = [map, await as(ZOE, 'nearbyShelves', { action: 'books', id }), await as(ZOE, 'getFriendBooks')];
    for (const book_id of ['b1', 'b2', 'b3']) {
      answers.push(await as(ZOE, 'getBook', { book_id, id: book_id }).catch((e) => e.data));
      answers.push(await as(ZOE, 'requestBook', { book_id, borrower_name: 'Zoe' }).catch((e) => e.data));
    }
    answers.push(await as(ZOE, 'getMyRequests'));
    // The area and the middle of it are what she agreed to show.
    const own = PRIVATE.filter((w) => !['AREA-', '32.987', '34.123'].includes(w));
    for (const answer of answers) assert.deepEqual(leaks(answer, [...own, ...OTHERS, NOA, DANA, EVE, 'Noa', '"noa"', '"l1"']), [], JSON.stringify(answer).slice(0, 300));
  } finally { seed = seedAlone; }
});

test('someone who shares a shelf sees the books and who has them, but nothing the other hid or keeps private', async () => {
  const seedAlone = seed;
  const couple = () => { seedAlone(); tables.shelf_partners = [{ id: 'sp', inviter_email: NOA, invitee_email: EVE, status: 'accepted', extra: {} }]; };
  seed = couple;
  try {
    // Eve runs these books too, so who has or wants one, and the stars on it, aren't private to
    // her; the rest is.
    const own = PRIVATE.filter((w) => !['AREA-', 'PLACE-', '+97250', 'PHONE-', 'WAITER', 'Borrower-Dana', 'DOOR-CODE', '32.987', '34.123', 'GUEST-SECRET', 'REVIEW-TEXT', '4.375', 'FIND-'].includes(w));
    await everyAnswer(EVE, (name, body, answer) => {
      assert.deepEqual(leaks(answer, [...own, 'PLACE-noa', 'GUEST-SECRET', 'DOOR-CODE', 'REVIEW-TEXT', 'PLACE-dana', 'AREA-dana']), [], `${name} ${JSON.stringify(body)}`);
    });
    // For everyone else nothing changes, except whose books they are.
    await everyAnswer(ZOE, (name, body, answer) => {
      const typed = JSON.stringify(body).includes(NOA) ? [] : [NOA];
      assert.deepEqual(leaks(answer, [...PRIVATE, ...OTHERS, ...typed, DANA, EVE]), [], `${name} ${JSON.stringify(body)}`);
    });
  } finally { seed = seedAlone; }
});

test('whoever asks for a book never gets the address of its owner', async () => {
  const { request } = await as(ZOE, 'requestBook', { book_id: 'b1', borrower_name: 'Zoe' });
  assert.equal(request.owner_name, 'Noa');
  assert.deepEqual(leaks(request, [NOA]), []);

  // Dana got a yes and is told where to pick it up. Once it was lent, it's no longer a request.
  assert.deepEqual((await as(DANA, 'getMyRequests')).requests, []);
  tables.lending_history = [];
  const { requests } = await as(DANA, 'getMyRequests');
  assert.deepEqual(requests.map((r) => [r.id, r.owner_name, r.handover.text]), [['r1', 'Noa', 'DOOR-CODE']]);
  assert.deepEqual(leaks(requests, [NOA]), []);
  assert.deepEqual((await as(EVE, 'getMyRequests')).requests, []);
  const zoes = (await as(ZOE, 'getMyRequests')).requests;
  assert.deepEqual(zoes.map((r) => [r.book_title, r.status]), [['Dune', 'pending']]);
  assert.deepEqual(leaks(zoes, [NOA]), []);
  for (const [name, body] of [['getMyRequests'], ['getBorrowedBooks'], ['getLendingHistory'], ['submitReview', { lending_history_id: 'h2', about: 'lender', rating: 5 }], ['returnBook', { book_id: 'b2' }]]) {
    seed();
    assert.deepEqual(leaks(await as(DANA, name, body), [NOA]), [], name);
  }
});

test('who waits for a book stays between them and its owner', async () => {
  const join = (email) => as(null, 'joinWaitlist', { book_id: 'b2', email });
  assert.deepEqual(await join('waiting@example.com'), await join('new@example.com'));
  await assert.rejects(as(null, 'joinWaitlist', { book_id: 'b3', email: 'new@example.com' }), /not found/);
});

test('a Want to read list is only its own', async () => {
  const titles = async (who, body = {}) => (await as(who, 'wantToRead', body)).wishes.map((w) => w.title);
  assert.deepEqual(await titles(NOA), ['WISH-noa']);
  assert.deepEqual(await titles(DANA, { id: 'bw', want: false }), []);
  assert.deepEqual(await titles(NOA), ['WISH-noa']); // nobody else can take it off
  assert.deepEqual(await titles(DANA, { book_id: 'b1', want: true }), ['Dune']);
  assert.deepEqual(await titles(DANA, { book_id: 'b1', want: true }), ['Dune']);
  await assert.rejects(as(DANA, 'wantToRead', { book_id: 'b3', want: true }), /not found/);
  assert.deepEqual(await titles(DANA, { book_id: 'b1', want: false }), []);
  assert.deepEqual(leaks((await as(NOA, 'getBook', { book_id: 'b1' })), [DANA, 'wish', 'star']), []);
});

test('someone without a name is never called by their address', async () => {
  for (const u of tables.users) if (u.id !== 'eve') Object.assign(u, { full_name: u.id === 'noa' ? NOA : '', username: '' });
  tables.connections.push({ id: 'c2', requester_email: DANA, recipient_email: EVE, status: 'accepted' });
  tables.libraries.forEach((l) => Object.assign(l, { owner_name: NOA, owner_username: '' }));
  tables.group_memberships.forEach((m) => { m.user_name = m.user_email; });
  const { suggested } = await as(EVE, 'getSuggestedUsers');
  assert.equal(suggested.length, 1);
  const seen = [suggested, (await as(EVE, 'getFriendBooks')).books, (await as(EVE, 'getGroupDetail', { group_id: 'g1' })).books, await as(EVE, 'groupReading', { group_id: 'g1' })];
  assert.deepEqual(leaks(seen, ['noa@', 'dana@', '"username":"noa', '"username":"dana']), []);
});

// The database refuses these columns to browsers, so asking for them would fail the whole page.
test('the browser asks only for columns it may read', async () => {
  const sql = readFileSync(new URL('../supabase/migrations/0021_private_addresses.sql', import.meta.url), 'utf8');
  for (const [name, def] of Object.entries(SCHEMA)) {
    let asked;
    const chain = new Proxy({}, { get: (_, k) => (k === 'select' ? (c) => { asked = c; return chain; } : k === 'range' ? async () => ({ data: [] }) : () => chain) });
    await createEntities({ from: () => chain }, { browser: true })[name].list();
    if (!def.hidden) { assert.equal(asked, '*'); continue; }
    const granted = sql.match(new RegExp(`grant select \\(([^)]*)\\)\\s+on public\\.${def.table} `))[1].split(/,\s*/);
    assert.deepEqual(asked.split(','), granted, name);
    assert.ok(!granted.includes('created_by'));
  }
});
