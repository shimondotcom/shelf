// Dewey's text about books without a cover: who gets it, when, and what a photo sent back does.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 't';

const { handlers } = await import('../server/registry.js');
const { templateName } = await import('../server/shared/whatsappTemplates.js');
const { askForCovers, handleCoverPhoto, toldAbout } = await import('../server/agent/coverAsk.js');

const NOON = new Date('2026-12-29T10:00:00Z'); // a Tuesday, noon in Israel
let tables, sent, approved;
const value = (row, k) => (k.startsWith('extra->>') ? row.extra?.[k.slice(8)] : row[k]);
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'content.twilio.com') return json({ contents: ['cover_missing', 'covers_missing'].map((k) => ({ friendly_name: templateName(k, 'en'), sid: k, approval_requests: { status: approved ? 'approved' : 'pending', category: 'UTILITY' } })) });
  if (url.host === 'api.twilio.com') { sent.push(Object.fromEntries(new URLSearchParams(init.body))); return json({ sid: 'SM1' }, 201); }
  const name = url.pathname.split('/').pop();
  const rows = (tables[name] ||= []);
  const hits = rows.filter((r) => [...url.searchParams].every(([k, v]) => {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) return true;
    const have = value(r, k);
    if (v === 'is.null') return have == null;
    if (v.startsWith('eq.')) return have != null && String(have) === v.slice(3);
    return true;
  }));
  const body = init.body ? JSON.parse(init.body) : null;
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  if (init.method === 'POST') {
    const made = [body].flat();
    if (made.some((m) => m.id && rows.some((r) => r.id === m.id))) return json({ message: 'duplicate key value' }, 409);
    rows.push(...made); return reply(made);
  }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[name] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const ago = (h, at = NOON) => new Date(at.getTime() - h * 3600000).toISOString();
const person = (id, phone, wrote, extra = {}) => {
  const email = `${id}@example.com`;
  tables.users.push({ id, email, phone_number: phone, extra });
  tables.whatsapp_links.push({ id, user_id: id, phone });
  tables.whatsapp_contacts.push({ id, address: `whatsapp:${phone}`, sender: 'whatsapp:+12165009420', user_email: email, last_inbound_at: wrote });
  return email;
};
const book = (id, owner_email, more = {}) => { tables.books.push({ id, owner_email, title: `Book ${id}`, author: 'Ana Levi', status: 'available', cover_image: null, created_date: ago(5), extra: {}, ...more }); };
const run = async (at = NOON) => {
  const RealDate = Date;
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [at.getTime()])); } static now() { return at.getTime(); } };
  try { return (await (await handlers.sendCoverAsks(new Request('https://x', { method: 'POST' }))).json()).sent; } finally { globalThis.Date = RealDate; }
};

beforeEach(() => {
  tables = { users: [], whatsapp_links: [], whatsapp_contacts: [], whatsapp_alerts: [], books: [], libraries: [] };
  sent = [];
  approved = true;
});

// First, because what Twilio says about templates is remembered for ten minutes.
test('a template Meta has not approved yet is tried again later, and nothing is noted', async () => {
  approved = false;
  const a = person('a', '+972541111111', ago(30));
  book('1', a);
  assert.equal(await run(new Date(+NOON - 3600000)), 0);
  assert.deepEqual([sent.length, tables.books[0].extra, tables.whatsapp_alerts.length], [0, {}, 0]);
});

test('one text about all of them, each book once, and only the owner hears of it', async () => {
  const a = person('a', '+972541111111', ago(2));
  person('b', '+972542222222', ago(2)); // all of theirs have covers
  book('1', a); book('2', a, { cover_image: '' }); book('3', a, { cover_image: 'https://x/c.jpg' });
  book('4', a, { status: 'checked_out' }); book('5', a, { extra: { cover_asked: ago(30) } }); book('6', 'b@example.com', { cover_image: 'https://x/d.jpg' });
  book('7', 'nobody@example.com'); // no WhatsApp
  assert.equal(await run(), 1);
  assert.equal(sent[0].To, 'whatsapp:+972541111111');
  assert.equal(sent[0].Body, "I couldn't find covers for Book 1, Book 2. Send me a photo of each front, one book at a time, and I'll add them.");
  assert.deepEqual(tables.users[0].extra.agent_state.cover_ask.books.map((b) => [b.id, b.told]), [['1', true], ['2', true]]);
  assert.equal(await run(), 0);
  // An older one waits until a week has passed since the last text.
  book('8', a, { created_date: ago(40) });
  assert.equal(await run(new Date(+NOON + 24 * 3600000)), 0);
  assert.equal(await run(new Date(+NOON + 7 * 24 * 3600000)), 1);
  assert.deepEqual([sent[1].ContentSid, JSON.parse(sent[1].ContentVariables)], ['cover_missing', { 1: 'Book 8' }]);
});

test('not at night, on Shabbat, while they are adding books or talking, or after STOP', async () => {
  const a = person('a', '+972541111111', ago(30));
  book('1', a);
  assert.equal(await run(new Date('2026-12-30T00:30:00Z')), 0); // night
  assert.equal(await run(new Date('2027-01-02T10:00:00Z')), 0); // Shabbat
  assert.equal(await run(new Date('2026-12-30T04:45:00Z')), 0); // 6:45 in the morning
  tables.books[0].created_date = ago(0.05);
  assert.equal(await run(), 0);
  tables.books[0].created_date = ago(5);
  tables.whatsapp_contacts[0].last_inbound_at = ago(0.05);
  assert.equal(await run(), 0);
  tables.whatsapp_contacts[0].last_inbound_at = ago(0.2);
  tables.users[0].extra = { agent_state: { pending: [{}] } }; // he waits for an answer
  assert.equal(await run(), 0);
  tables.users[0].extra = {};
  tables.whatsapp_contacts[0].last_inbound_at = ago(30);
  tables.whatsapp_contacts[0].stopped_at = ago(1);
  assert.equal(await run(), 0);
  tables.whatsapp_contacts[0].stopped_at = null;
  tables.users[0].alert_channel = 'email';
  assert.equal(await run(), 0);
  tables.users[0].alert_channel = 'both';
  tables.users[0].extra = { agent_state: { underage: true } };
  assert.equal(await run(), 0);
  tables.users[0].extra = {};
  assert.equal(sent.length, 0);
  assert.equal(await run(), 1);
});

test('minutes after they add books, also late in the evening and again the next day, but not on Shabbat', async () => {
  const late = new Date('2026-12-29T21:00:00Z'); // 11 pm in Israel
  const a = person('a', '+972541111111', ago(0.2, late));
  book('1', a, { created_date: ago(0.2, late) });
  assert.equal(await run(late), 1);
  assert.match(sent[0].Body, /^I couldn't find a cover for Book 1\./);
  const next = new Date('2026-12-30T10:00:00Z');
  book('2', a, { created_date: ago(0.2, next) });
  assert.equal(await run(next), 1);
  const shabbat = new Date('2027-01-02T10:00:00Z');
  book('3', a, { created_date: ago(0.2, shabbat) });
  assert.equal(await run(shabbat), 0);
});

test('a photo sent back lands on that book, also when he already waited for others', async () => {
  const at = NOON.getTime();
  const books = [{ id: '1', title: 'Walden', author: 'Henry Thoreau' }, { id: '2', title: 'Dune', author: 'Frank Herbert' }];
  const held = askForCovers({ lang: 'en' }, [books[0]], { photoCover: () => '', now: () => NOON }, {}, true);
  assert.deepEqual([held.line, held.asked], ['', []]);
  const state = toldAbout({ ...held.state, offer: { kind: 'x' } }, books, at);
  assert.deepEqual(state.cover_ask.books.map((b) => b.id), ['1', '2']);
  assert.ok(state.offer);
  const set = [];
  const deps = { now: () => NOON, existingBooks: async () => books, photoCover: async () => 'https://x/c.jpg', setCover: async (...x) => set.push(x) };
  const out = await handleCoverPhoto({ lang: 'en' }, { data: 'x' }, { books: [{ title: 'Dune', author: 'Frank Herbert' }] }, deps, state);
  assert.deepEqual(set, [['2', 'https://x/c.jpg']]);
  assert.deepEqual(out.replies, ["✓ Dune was on your shelf without a cover, and I've added the cover now. Still without one: Walden."]);
});

test('a title spelled a little differently on the cover is still that book, but another by the same author is not', async () => {
  const books = [{ id: '1', title: 'Pirkei Avot', author: 'Samson Raphael Hirsch' }, { id: '2', title: 'Reason to Believe', author: 'Dovid Gottlieb' }];
  const photo = async (title, author) => {
    const set = [];
    const deps = { now: () => NOON, existingBooks: async () => books, photoCover: async () => 'https://x/c.jpg', setCover: async (id) => set.push(id) };
    await handleCoverPhoto({ lang: 'en' }, { data: 'x' }, { books: [{ title, author }] }, deps, toldAbout({}, books, NOON.getTime()));
    return set;
  };
  assert.deepEqual(await photo('The Hirsch Pirkei Avos', 'Rav Samson Raphael Hirsch'), ['1']);
  assert.deepEqual(await photo('The Hirsch Chumash', 'Rav Samson Raphael Hirsch'), []);
  assert.deepEqual(await photo('Pirkei Avos Treasury', 'Moshe Lieber'), []);
});
