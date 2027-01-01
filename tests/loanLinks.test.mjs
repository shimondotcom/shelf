// Lending a book by phone number (functions/shared/loanLinks.ts), from the website's function to
// the borrower pressing send in WhatsApp, on an in-memory database.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
process.env.SUPABASE_ANON_KEY = 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 'test';
delete process.env.RESEND_API_KEY;

let tables = {};
let ids = 0;
let outside = []; // every request that isn't the database
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset'].includes(k)) return true;
  if (k === 'or') return true;
  const have = String((k.startsWith('extra->>') ? row.extra?.[k.slice(8)] : row[k]) ?? '');
  if (v.startsWith('eq.')) return have === v.slice(3);
  if (v.startsWith('is.')) return have === v.slice(3).replace('null', '');
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (!url.pathname.startsWith('/rest/')) { outside.push([url.host, String(init.body || '')]); return json({}); }
  const body = init.body ? JSON.parse(init.body) : null;
  const name = url.pathname.split('/').pop();
  const rows = (tables[name] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const { invokeFunction, setRegistry, admin } = await import('../server/client.js');
const { handlers } = await import('../server/registry.js');
const { createEntities } = await import('../lib/entities.js');
const { fullNumber, readLoanCode, claimText, claimLang } = await import('../server/shared/loanLinks.js');
const { readJoinCode } = await import('../server/shared/invites.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { scrub } = await import('../server/agent/learn.js');
const { GET } = await import('../api/join/[code].js');
setRegistry(handlers);

const NOA = 'noa@example.com';
const DANA = 'wa-1234567890abcdef@phone.shelf.is';
const EVE = 'eve@example.com';
beforeEach(() => {
  outside = [];
  const now = new Date().toISOString();
  const row = (r) => ({ created_date: now, updated_date: now, extra: {}, ...r });
  tables = {
    users: [row({ id: 'noa', email: NOA, full_name: 'Noa Levi' }), row({ id: 'dana', email: DANA, full_name: 'Dana' }), row({ id: 'eve', email: EVE, full_name: 'Eve' })],
    libraries: [row({ id: 'l1', owner_email: NOA, owner_name: 'Noa Levi' })],
    books: [row({ id: 'b1', title: 'Dune', status: 'available', library_id: 'l1', owner_email: NOA })],
    whatsapp_links: [row({ id: 'w1', user_id: 'noa', phone: '+972501111111' }), row({ id: 'w2', user_id: 'dana', phone: '+972541234567' }), row({ id: 'w3', user_id: 'eve', phone: '+972522222222' })],
  };
});

const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
const lend = (more = {}) => as(NOA, 'lendBook', { book_id: 'b1', borrower_name: 'Dana L', borrower_phone: '054-123-4567', due_date: '2027-01-30', ...more });
const db = createEntities(admin);
const states = {};
const text = async (id, said, extra = {}) => {
  const user = { ...tables.users.find((u) => u.id === id) };
  const deps = { ...inviteDeps(db), existingBooks: async () => [], loadState: async () => states[id], saveState: async (_u, s) => { states[id] = s; }, shelfUrl: () => '' };
  return (await handleMessage({ user, text: said, ...extra }, deps)).replies;
};
const codeIn = (message) => readLoanCode(message);
const book = () => tables.books[0];
const loan = () => tables.guest_loans[0];

test('phone numbers, as people type them', () => {
  const il = '+972501111111';
  for (const t of ['054-123-4567', '0541234567', '+972 54 123 4567', '+972 (0)54-123-4567', '00972541234567', '972541234567', '541234567', '\u2066+972 54-123-4567\u2069']) assert.equal(fullNumber(t, il), '+972541234567', t);
  assert.equal(fullNumber('(212) 555-0123', '+12125550000'), '+12125550123');
  assert.equal(fullNumber('054-123-4567', '+12125550000'), '+972541234567'); // living in Israel with an American number
  assert.equal(fullNumber('054-123-4567', ''), '+972541234567');
  assert.equal(fullNumber('07700 900123', '+447700900000'), '+447700900123');
  assert.equal(fullNumber('0612345678', '+33612345670'), '+33612345678');
  for (const t of ['', 'Dana', '12', '0612345678', '555-0123', 'dana@example.com', '+0541234567']) assert.equal(fullNumber(t, ''), null, t);
});

test('the text a link types in: one code, in the lender\'s language', () => {
  for (const lang of ['en', 'he', 'ar', 'es', 'fr', 'de', 'hi', 'pt', 'zh']) {
    const said = claimText('LOAN-K7QP2MX4', lang, 'Noa');
    assert.equal(readLoanCode(said), 'LOAN-K7QP2MX4', said);
    assert.equal(readJoinCode(said), null, said);
    assert.equal(claimLang(said), lang === 'en' ? null : lang);
    assert.ok(!scrub(said).includes('K7QP2MX4'), said);
  }
  assert.equal(claimLang('I have a loan'), undefined);
});

test('lending by phone number: nobody is written to, and the lender gets a message to send', async () => {
  const r = await lend();
  assert.equal(r.invite.phone, '+972541234567');
  assert.match(r.invite.message, /^📚 I lent you "Dune" on Shelf\.[^\n]+\nhttps:\/\/shelf\.is\/join\/LOAN-[A-Z0-9]{8}$/);
  assert.equal(book().status, 'checked_out');
  assert.match(book().borrower_email, /^guest-\w+@phone\.shelf\.is$/);
  assert.deepEqual(tables.notifications.map((n) => n.recipient_email), [NOA]);
  assert.equal(tables.connections?.length || 0, 0);
  assert.equal(outside.filter(([, body]) => body.includes('54') && /guest-|1234567/.test(body)).length, 0);
  // Whether the number is on Shelf, and whose it is, isn't said.
  assert.doesNotMatch(JSON.stringify(r), /wa-1234567890abcdef|"Dana"/);
});

test('numbers that can\'t be right', async () => {
  await assert.rejects(lend({ borrower_phone: '12345' }), /doesn't look right/);
  await assert.rejects(lend({ borrower_phone: '050-1111111' }), /your own number/);
  await assert.rejects(as(EVE, 'lendBook', { book_id: 'b1', borrower_phone: '054-123-4567' }), /Only the book owner/);
  assert.equal(book().status, 'available');
});

test('the borrower presses send: the loan is theirs and they are friends', async () => {
  const code = codeIn((await lend()).invite.message);
  const page = await (await GET(new Request(`https://shelf.is/join/${code}`))).text();
  assert.match(page, /<h1>Noa lent you a book<\/h1>/);
  assert.doesNotMatch(page, /Dune|1234567|Levi/);

  const [reply] = await text('dana', claimText(code, 'en', 'Noa'), { isNew: true });
  assert.match(reply, /^Hi Dana, I'm Dewey 🤓, your Shelf librarian\. ✓ You have Dune from Noa Levi, due back January 30\./);
  assert.match(reply, /You and Noa Levi are now connected/);
  assert.match(reply, /watch\/en\n\nGot books you'd lend\? Send me one photo/);
  assert.deepEqual([book().borrower_email, book().borrower_name], [DANA, 'Dana L']);
  assert.equal(tables.lending_history[0].borrower_email, DANA);
  assert.deepEqual(tables.connections.map((c) => [c.requester_email, c.recipient_email, c.status]), [[NOA, DANA, 'accepted']]);
  assert.equal(loan().extra.guest_phone, null);
  assert.ok(loan().recipient_confirmed_at && loan().extra.claimed_at);

  assert.match((await text('dana', code))[0], /^You have Dune from Noa Levi/); // again: nothing new
  assert.equal(tables.connections.length, 1);
  assert.match((await text('eve', code))[0], /doesn't work anymore/);
  assert.match((await text('dana', 'undo'))[0], /no longer connected/);
  assert.equal(tables.connections.length, 0);
  assert.equal(book().borrower_email, DANA); // still has the book
});

test('a forwarded link, the lender\'s own tap, and a book that is back', async () => {
  const code = codeIn((await lend()).invite.message);
  const other = (await text('eve', code))[0];
  assert.match(other, /another phone number.*Noa Levi/);
  assert.doesNotMatch(other, /Dune|1234567/);
  assert.match((await text('noa', code))[0], /whoever you lent Dune to/);
  assert.match(book().borrower_email, /^guest-/);
  assert.match((await text('dana', 'LOAN-ZZZZZZZ2'))[0], /doesn't work anymore/);

  await as(NOA, 'returnBook', { book_id: 'b1' });
  assert.equal(loan().status, 'returned');
  assert.equal(loan().extra.guest_phone, null);
  assert.match((await text('dana', code))[0], /already back with Noa Levi/);
  assert.equal(tables.connections?.length || 0, 0);
});

test('a book lent by email moves to the borrower\'s WhatsApp account', async () => {
  await as(NOA, 'lendBook', { book_id: 'b1', borrower_name: 'Dana', borrower_email: 'dana@example.com', due_date: '2027-01-30' });
  assert.deepEqual(tables.connections.map((c) => [c.recipient_email, c.status]), [['dana@example.com', 'pending']]);
  const { message, phone } = await as(NOA, 'getLoanInvite', { book_id: 'b1' });
  assert.equal(phone, null);
  await assert.rejects(as(EVE, 'getLoanInvite', { book_id: 'b1' }), /Only the book owner/);
  await text('dana', codeIn(message));
  assert.equal(book().borrower_email, DANA);
  assert.deepEqual(tables.connections.map((c) => [c.recipient_email, c.status]), [[DANA, 'accepted']]);
  await assert.rejects(as(NOA, 'getLoanInvite', { book_id: 'b1' }), /Loan not found/);
});

test('once someone has an account with that address, a link can\'t take the loan from them', async () => {
  await as(NOA, 'lendBook', { book_id: 'b1', borrower_name: 'Dana', borrower_email: 'dana@example.com' });
  const { message } = await as(NOA, 'getLoanInvite', { book_id: 'b1' });
  tables.users.push({ id: 'd2', email: 'dana@example.com', full_name: 'Dana', extra: {} });
  assert.match((await text('eve', codeIn(message)))[0], /doesn't work anymore/);
  assert.equal(book().borrower_email, 'dana@example.com');
});

test('a no to being friends stays a no', async () => {
  tables.connections = [{ id: 'c', requester_email: NOA, recipient_email: DANA, status: 'declined', extra: {} }];
  const [reply] = await text('dana', codeIn((await lend()).invite.message));
  assert.match(reply, /You have Dune/);
  assert.doesNotMatch(reply, /connected/);
  assert.equal(tables.connections[0].status, 'declined');
});

test('adding a friend by phone number: a message to send, nothing kept, and whoever sends it becomes a friend', async () => {
  const r = await as(NOA, 'getInviteLink', { phone: '054-123-4567' });
  assert.equal(r.phone, '+972541234567');
  assert.match(r.message, /\/join\/[A-Z0-9]{8}$/);
  assert.match(r.connect_message, /\/connect-whatsapp\?again=1$/);
  // The same answer for a number nobody on Shelf has.
  assert.deepEqual(await as(NOA, 'getInviteLink', { phone: '054-999-9999' }), { ...r, phone: '+972549999999' });
  assert.equal(outside.length, 0);
  const kept = JSON.stringify({ ...tables, whatsapp_links: [] });
  assert.ok(!/541234567|549999999/.test(kept));
  assert.equal((tables.connections || []).length, 0);

  await assert.rejects(as(NOA, 'getInviteLink', { phone: '12345' }), /doesn't look right/);
  await assert.rejects(as(NOA, 'getInviteLink', { phone: '' }), /doesn't look right/);
  await assert.rejects(as(NOA, 'getInviteLink', { phone: '050-1111111' }), /your own number/);

  await text('dana', `Hi Dewey! Noa invited me to Shelf. My invite code is ${readJoinCode(r.message.split('/').pop())}`);
  const [c] = tables.connections;
  assert.deepEqual([c.requester_email, c.recipient_email, c.status], [NOA, DANA, 'accepted']);
});
