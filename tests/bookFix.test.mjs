// A message about books Dewey got wrong, sent once, and what the answer does (server/agent/bookFix.js).
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 't';

const { handlers } = await import('../server/registry.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { askFix } = await import('../server/agent/bookFix.js');

const FIX = {
  text: 'Shall I add Emma and Dune, and take off Persuasion by Ann Other? And which Agatha Christie do you have, and volumes 1 and 2 of Tales?',
  add: [{ title: 'Emma', author: 'Jane Austen' }, { title: 'Dune' }],
  remove: { id: 'wrong', title: 'Persuasion: A Life', author: 'Ann Other' },
  then: 'Which Agatha Christie do you have, and do you have volumes 1 and 2 of Tales?',
};

function chat(read = {}) {
  let shelf = [{ id: 'right', title: 'Persuasion', author: 'Jane Austen' }, { id: 'wrong', title: 'Persuasion: A Life', author: 'Ann Other' }, { id: 't', title: 'Tales: For Children', author: 'Omer Levi' }];
  let state = { lang: 'en', updated_at: new Date().toISOString(), book_fix: askFix(FIX, Date.now()) };
  const asked = [];
  const deps = {
    lookup: async (qs) => qs.map((q) => ({ found: true, title: q.title, author: q.title === 'Dune' ? 'Frank Herbert' : 'Somebody Else', matches: [] })),
    addBooks: async (_u, books) => { const added = books.map((b, i) => ({ ...b, id: `n${shelf.length + i}` })); shelf.push(...added); return { added, failed: [] }; },
    existingBooks: async () => [...shelf],
    doTask: async (_u, kind, { book }) => { assert.equal(kind, 'remove'); shelf = shelf.filter((b) => b.id !== book.id); },
    readFix: async (text, fix) => { asked.push(fix.asked); return { about: false, add: [], leave_out: [], take_off: 'unsaid', books: [], ...read[text] }; },
    identify: async () => ({ books: [{ title: 'Dune', author: 'Frank Herbert', confidence: 'high' }], unreadable_count: 0 }),
    classify: async () => ({ intent: 'chat' }), converse: async () => 'Hm.',
    loadState: async () => state, saveState: async (_u, s) => { state = s; },
  };
  const user = { id: 'u', email: 'noa@example.com' };
  return { titles: () => shelf.map((b) => b.title), shelf: () => shelf, asked, state: () => state, say: async (text, extra) => (await handleMessage({ user, text, ...extra }, deps)).replies.at(-1) };
}

test('a yes adds the books as they were written and takes off only the wrong one', async () => {
  const c = chat({ 'Curtain, and yes': { about: true, books: [{ title: 'Curtain', author: 'Agatha Christie' }, { title: 'Tales: Volume 1', author: 'Omer Levi' }, { title: 'Tales, Volume 2', author: 'Omer Levi' }] } });
  const reply = await c.say('Yes please');
  assert.match(reply, /✓ Added Emma, Dune\./);
  assert.match(reply, /✓ Persuasion \(Ann Other\) is off your shelf\.\n\nWhich Agatha Christie/);
  assert.deepEqual(c.titles(), ['Persuasion', 'Tales: For Children', 'Emma', 'Dune']);
  assert.deepEqual([c.shelf()[3].author, c.shelf()[3].needs_isbn], ['', true]);
  await c.say('Curtain, and yes');
  assert.equal(c.asked.at(-1), FIX.then);
  assert.deepEqual(c.titles().slice(4), ['Curtain', 'Tales Volume 1', 'Tales Volume 2']);
  assert.equal(c.shelf()[4].author, 'Agatha Christie'); // not the catalogue's other author
  assert.equal(c.state().book_fix, null);
});

test('part of an answer leaves the rest open, and a no changes nothing', async () => {
  const c = chat({ 'I have Curtain': { about: true, books: [{ title: 'Curtain', author: '' }] }, 'only Emma': { about: true, add: [1], leave_out: [2], take_off: 'no' } });
  assert.match(await c.say('I have Curtain'), /✓ Added Curtain\.[^]*Shall I still add Emma, Dune\? Shall I still take Persuasion \(Ann Other\) off your shelf\?$/);
  assert.match(await c.say('only Emma'), /✓ Added Emma\./);
  assert.ok(c.titles().includes('Persuasion: A Life') && !c.titles().includes('Dune'));
  assert.equal(c.state().book_fix, null);
  const d = chat();
  assert.equal(await d.say('no thanks'), 'No problem!');
  assert.equal(d.titles().length, 3);
});

test('another subject is answered as usual, and a later yes is not about this', async () => {
  const c = chat();
  await c.say('What is the weather like in Haifa today?');
  await c.say('yes');
  assert.equal(c.titles().length, 3);
  assert.ok(c.state().book_fix);
});

test('after a photo he asks about what is still open', async () => {
  const c = chat();
  assert.match(await c.say('', { images: [{ data: 'x' }] }), /Shall I still add Emma\? Shall I still take Persuasion \(Ann Other\) off/);
  assert.match(await c.say('yes'), /✓ Added Emma\./);
  assert.equal(c.titles().filter((t) => t === 'Dune').length, 1);
  assert.ok(!c.titles().includes('Persuasion: A Life'));
});

let tables, sent;
const get = (row, k) => (k.startsWith('extra->') ? row.extra?.[k.replace(/^extra->>?/, '')] : row[k]);
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
beforeEach(() => {
  sent = [];
  tables = {
    users: [{ id: 'u', email: 'noa@example.com', extra: { agent_state: { lang: 'en' }, book_fix: { ...FIX, due: ago(0), checked: ago(1) } } }, { id: 'v', email: 'v@example.com', extra: {} }],
    whatsapp_links: [{ id: 'l', user_id: 'u', phone: '+972541111111' }],
    whatsapp_contacts: [{ id: 'c', address: 'whatsapp:+972541111111', sender: 'whatsapp:+12165009420', user_email: 'noa@example.com', last_inbound_at: ago(2) }],
    whatsapp_alerts: [], books: [{ id: 'wrong', owner_email: 'noa@example.com', title: 'Persuasion', created_date: ago(3), extra: {} }],
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input?.url || input));
    const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
    if (url.host === 'api.twilio.com') { sent.push(Object.fromEntries(new URLSearchParams(init.body))); return json({ sid: 'SM1' }, 201); }
    if (url.pathname.endsWith('/generate_link')) { const { email } = JSON.parse(init.body); return json({ id: 'auth', email, hashed_token: `hash-${email}` }); }
    const rows = (tables[url.pathname.split('/').pop()] ||= []);
    const hits = rows.filter((r) => [...url.searchParams].every(([k, v]) => {
      if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) return true;
      if (v === 'not.is.null') return get(r, k) != null;
      return !v.startsWith('eq.') || String(get(r, k)) === v.slice(3);
    }));
    const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
    const body = init.body ? JSON.parse(init.body) : null;
    if (init.method === 'POST' && [body].flat().some((b) => b.id && rows.some((r) => r.id === b.id))) return json({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409);
    if (init.method === 'POST') rows.push(...[body].flat());
    if (init.method === 'PATCH') hits.forEach((r) => Object.assign(r, body));
    return json(one ? hits[0] : init.method === 'POST' ? [body].flat() : hits);
  };
});
const run = async () => (await (await handlers.sendBookFix(new Request('https://x', { method: 'POST' }))).json()).sent;

test('it is sent once, word for word, and then he waits for the answer', async () => {
  assert.equal(await run(), 1);
  assert.deepEqual([sent[0].To, sent[0].Body], ['whatsapp:+972541111111', FIX.text]);
  assert.equal(tables.users[0].extra.agent_state.book_fix.remove.id, 'wrong');
  assert.equal(await run(), 0);
  assert.equal(sent.length, 1);
});

test('nothing goes out when they wrote, or their shelf changed, since it was written', async () => {
  tables.whatsapp_contacts[0].last_inbound_at = ago(0.5);
  assert.equal(await run(), 0);
  tables.whatsapp_contacts[0].last_inbound_at = ago(2);
  tables.books.push({ id: 'new', owner_email: 'noa@example.com', title: 'Emma', created_date: ago(0.5), extra: {} });
  assert.equal(await run(), 0);
  tables.books = [];
  assert.equal(await run(), 0);
  assert.equal(sent.length, 0);
});

test('a message without books in it is only sent, once, and he waits for nothing', async () => {
  tables.users[0].extra.book_fix = { due: ago(0), checked: ago(1), text: 'Sorry about earlier!' };
  tables.books = [];
  assert.equal(await run(), 1);
  assert.equal(sent[0].Body, 'Sorry about earlier!');
  assert.deepEqual([tables.users[0].extra.book_fix ?? null, tables.users[0].extra.agent_state], [null, { lang: 'en' }]);
  assert.equal(await run(), 0);
});

test('{link} becomes the way into their own shelf, and is not kept', async () => {
  tables.users[0].extra.book_fix = { due: ago(0), checked: ago(1), text: 'Sorry! Your shelf: {link}\nIt signs you in.' };
  tables.books = [];
  assert.equal(await run(), 1);
  assert.equal(sent[0].To, 'whatsapp:+972541111111');
  assert.equal(sent[0].Body, 'Sorry! Your shelf: https://shelf.is/auth/link?token_hash=hash-noa%40example.com&next=%2Fdashboard\nIt signs you in.');
  assert.doesNotMatch(JSON.stringify(tables), /token_hash|hash-noa/);
});

test('someone who got one before can get another, also only once', async () => {
  tables.books = [];
  tables.users[0].extra.book_fix = { due: ago(0), checked: ago(1), text: 'The first' };
  assert.equal(await run(), 1);
  tables.users[0].extra.book_fix = { due: ago(0), checked: ago(0.9), text: 'The second' };
  const second = tables.users[0].extra.book_fix;
  assert.equal(await run(), 1);
  assert.equal(sent[1].Body, 'The second');
  tables.users[0].extra.book_fix = second;
  assert.equal(await run(), 0);
  assert.equal(sent.length, 2);
});
