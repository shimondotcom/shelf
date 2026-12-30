// Sharing with readers nearby (functions/shared/nearby.ts), on the website and through Dewey
// (server/agent/strangers.js, know.js), on an in-memory database.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
process.env.GOOGLE_MAPS_API_KEY = 'test';
Object.assign(process.env, { DEPOSITS_ENABLED: 'true', STRIPE_SECRET_KEY: 'sk_test',  TWILIO_ACCOUNT_SID: 'AC', TWILIO_AUTH_TOKEN: 't' });

const tables = {};
const emails = [];
const sent = [];
let ids = 0;
const matches = (row, params) => [...params].every(([k, v]) => {
  if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) return true;
  const name = k.replace(/^extra->>?/, '');
  if (k.startsWith('extra->>') && /^is\.(true|false)$/.test(v)) throw new Error('the database refuses this: extra is text');
  const have = row[name] ?? row.extra?.[name] ?? null;
  if (v === 'not.is.null') return have !== null;
  if (v === 'is.null') return have === null;
  if (v.startsWith('eq.')) return String(have ?? '') === v.slice(3);
  if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(have));
  return true;
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { emails.push(JSON.parse(init.body)); return json({ id: 'e' }); }
  if (url.host === 'maps.googleapis.com') {
    const place = (name, lat, lng) => ({ types: ['locality'], address_components: [{ long_name: name, short_name: name, types: ['locality'] }], geometry: { location: { lat, lng } } });
    const r = /jerusalem/i.test(url.searchParams.get('address')) ? place('Jerusalem', 31.77, 35.21) : null;
    return json({ status: r ? 'OK' : 'ZERO_RESULTS', results: r ? [r] : [] });
  }
  if (url.host.includes('twilio')) {
    if (url.host.startsWith('content')) return json(init.method === 'POST' ? { sid: JSON.parse(init.body).friendly_name } : { contents: [] });
    sent.push(Object.fromEntries(new URLSearchParams(String(init.body))));
    return json({ sid: `SM${sent.length}` });
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  const hits = rows.filter((r) => matches(r, url.searchParams));
  if (init.method === 'POST') { const made = [body].flat().map((r) => ({ id: `n${ids++}`, created_date: new Date().toISOString(), ...r })); rows.push(...made); return reply(made); }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body, { extra: { ...r.extra, ...body.extra } })); return reply(hits); }
  return reply(hits);
};

const { admin, invokeFunction, setRegistry } = await import('../server/client.js');
const { createEntities } = await import('../lib/entities.js');
const { handlers } = await import('../server/registry.js');
const { handleAlertReply } = await import('../server/agent/alerts.js');
const { inviteNudge, readCommand } = await import('../server/agent/invite.js');
const { KNOWS_NOBODY, emptyMap, nearNudge, readNearAsk } = await import('../server/agent/strangers.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { cityOf } = await import('../server/shared/area.js');
const { cleanWords } = await import('../server/shared/groupRequests.js');
const { initials } = await import('../server/shared/nearby.js');
const { outlineOf } = await import('../server/shared/outlines.js');
const { taskDeps } = await import('../server/agent/taskDeps.js');
setRegistry(handlers);
const db = createEntities(admin);

const [SAM, NEW, ARI, LEA] = ['sam', 'new', 'ari', 'lea'].map((n) => `${n}@x.com`);
const as = async (actorEmail, name, body = {}) => (await invokeFunction(name, body, { actorEmail })).data;
const near = (who, action, body = {}) => as(who, 'nearbyShelves', { action, ...body });
const BAKA = { address: 'Baka, Jerusalem', lat: 31.75, lng: 35.22 };
const user = (id) => tables.users.find((u) => u.id === id);

beforeEach(() => {
  emails.length = sent.length = 0;
  for (const k of Object.keys(tables)) delete tables[k];
  const at = '2026-01-01T10:00:00.000Z';
  Object.assign(tables, {
    users: [
      { id: 'sam', email: SAM, full_name: 'Sam Levi', phone_number: '+972540000001', extra: { share_nearby: true } }, { id: 'lea', email: LEA, full_name: 'Lea Bar', extra: { share_nearby: true } },
      { id: 'new', email: NEW, full_name: 'Dana', extra: {} }, { id: 'ari', email: ARI, full_name: 'Ari Katz', extra: {} },
    ],
    libraries: [
      { id: 'l1', owner_email: SAM, owner_name: 'Sam Levi', owner_username: 'samlevi', ...BAKA }, { id: 'l2', owner_email: LEA, owner_name: 'Lea Bar', ...BAKA },
      { id: 'l3', owner_email: NEW, address: 'Jerusalem', lat: 31.77, lng: 35.21 }, { id: 'l4', owner_email: ARI, address: 'Katzrin', lat: 32.99, lng: 35.69 },
    ],
    books: [
      { id: 'b1', title: 'Dune', status: 'available', library_id: 'l1', owner_email: SAM, owner_name: 'Sam Levi', created_date: at }, { id: 'b2', title: 'Hidden', status: 'personal', library_id: 'l1', owner_email: SAM, extra: { only_me: true }, created_date: at },
      { id: 'b3', title: 'Emma', status: 'available', library_id: 'l2', owner_email: LEA, created_date: at }, { id: 'b4', title: 'Kim', status: 'available', library_id: 'l2', owner_email: LEA, created_date: at },
      { id: 'b5', title: 'Ulysses', status: 'available', library_id: 'l4', owner_email: ARI, created_date: at },
    ],
    connections: [], group_memberships: [], shelf_partners: [], lending_requests: [], lending_history: [], known_people: [], deposits: [],
    area_outlines: [], notifications: [], notification_queue: [], whatsapp_links: [], whatsapp_contacts: [], whatsapp_alerts: [], email_templates: [],
  });
});

test('initials, in any alphabet, and none when there is no real name', () => {
  assert.deepEqual(['Sam Levi', 'dana', 'שירה כהן', 'Ana María de la Cruz', 'sam@x.com', 'A member', ''].map(initials), ['S.L.', 'D.', 'ש.כ.', 'A.C.', '', '', '']);
});

test('one circle around the neighborhood, with initials and a count, and only for who shares', async () => {
  const { circles, share, area } = await near(NEW, 'map');
  assert.deepEqual(circles, [{ id: '31.75,35.22', area: 'Baka, Jerusalem', lat: 31.75, lng: 35.22, radius: 350, line: null, shelves: [{ who: 'L.B.', books: 2 }, { who: 'S.L.', books: 1 }], books: 3, mine: false }]);
  assert.deepEqual([share, area], [null, 'Jerusalem']);
  assert.equal((await near(SAM, 'map')).circles[0].mine, true);
});

test('a lone shelf in a town: a small circle and no initials', async () => {
  user('ari').extra.share_nearby = true;
  const c = (await near(NEW, 'map')).circles.find((x) => x.area === 'Katzrin');
  assert.deepEqual([c.radius, c.shelves], [500, [{ who: 'A reader near you', books: 1 }]]);
});

test('a neighborhood with a known outline is drawn with it, also when its middle is a little different', async () => {
  const at = (id, lat, lng) => Object.assign(tables.libraries.find((l) => l.id === id), { address: 'Kerem Hateimanim, Tel Aviv-Yafo', lat, lng });
  at('l1', 32.07, 34.77);
  at('l2', 32.069, 34.766);
  const { circles } = await near(NEW, 'map');
  assert.equal(circles.length, 1);
  assert.ok(circles[0].line.length > 5);
  assert.ok(circles[0].line.every(([lng, lat]) => Math.abs(lat - 32.07) < 0.01 && Math.abs(lng - 34.766) < 0.01));
  assert.equal((await near(NEW, 'books', { id: circles[0].id })).books.length, 3);
});

test('any other neighborhood is looked up once, and drawn with its outline from then on', async () => {
  const real = globalThis.fetch;
  const asked = [];
  let busy = true;
  const tags = { name: 'בקעה', 'name:en': 'Baka', place: 'neighbourhood' };
  const line = [[35.215, 31.745], [35.225, 31.745], [35.225, 31.755], [35.215, 31.755], [35.215, 31.745]];
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes('overpass')) return real(url, init);
    const query = init.body.get('data');
    asked.push(query);
    if (busy) return new Response('too busy', { status: 504 });
    return Response.json({ elements: query.includes('out geom')
      ? [{ type: 'way', id: 7, tags, geometry: line.map(([lon, lat]) => ({ lon, lat })) }]
      : [{ type: 'way', id: 6, tags: { name: 'Talpiot', place: 'neighbourhood' }, bounds: { minlat: 31.745, maxlat: 31.755, minlon: 35.215, maxlon: 35.225 } },
        { type: 'way', id: 7, tags, bounds: { minlat: 31.745, maxlat: 31.755, minlon: 35.215, maxlon: 35.225 } }] });
  };
  try {
    const run = async () => (await invokeFunction('findAreaOutlines', {}, { service: true })).data;
    assert.deepEqual(await run(), { found: 0, none: 0, failed: 1 });
    assert.equal((await near(NEW, 'map')).circles[0].line, null);
    busy = false;
    assert.deepEqual(await run(), { found: 1, none: 0, failed: 0 });
    assert.doesNotMatch(asked.join(), /x\.com|Sam|Lea|Levi/);
    const { circles: [c] } = await near(NEW, 'map');
    assert.deepEqual([c.line, c.books, c.shelves.length], [line, 3, 2]);
    assert.equal((await near(NEW, 'books', { id: c.id })).books.length, 3);
    const before = asked.length;
    assert.deepEqual(await run(), { found: 0, none: 0, failed: 0 });
    assert.equal(asked.length, before);
  } finally { globalThis.fetch = real; }
});

test('an outline is only for that neighborhood, in that town', () => {
  const spelled = (name, lat = 32.061, lng = 34.765) => !!outlineOf({ name, lat, lng });
  assert.deepEqual([spelled('Neve Tsedek, Tel Aviv-Yafo'), spelled('נווה צדק, תל אביב-יפו')], [true, true]);
  assert.deepEqual([spelled('Tel Aviv-Yafo'), spelled('Baka, Jerusalem'), spelled('Neve Tzedek, Haifa', 32.8, 34.99)], [false, false, false]);
});

test('a circle opens into its books, with nothing that leads to whose they are', async () => {
  const { books } = await near(NEW, 'books', { id: '31.75,35.22' });
  assert.deepEqual(books.map((b) => [b.title, b.ownerName, b.shelf, b.library_id]), [['Emma', 'L.B.', 0, null], ['Kim', 'L.B.', 0, null], ['Dune', 'S.L.', 1, null]]);
  assert.ok(books.every((b) => b.deposit));
  assert.doesNotMatch(JSON.stringify(books), /Sam|Lea|@x\.com|samlevi|Hidden|\+972/);
  const own = (await near(SAM, 'books', { id: '31.75,35.22' })).books; // their own first, as others see it
  assert.deepEqual(own.map((b) => [b.title, b.ownerName, !!b.mine]), [['Dune', 'S.L.', true], ['Emma', 'L.B.', false], ['Kim', 'L.B.', false]]);
  assert.doesNotMatch(JSON.stringify(own), /Hidden|@x\.com/);
  assert.deepEqual((await near(NEW, 'books', { id: '32.99,35.69' })).books, []); // Ari doesn't share
});

test('Browse has the books around them, not those far away', async () => {
  const titles = async (who) => (await as(who, 'getFriendBooks')).books.map((b) => b.title).sort();
  assert.deepEqual(await titles(NEW), ['Dune', 'Emma', 'Kim']);
  assert.deepEqual(await titles(ARI), []);
  user('sam').extra.share_nearby = false;
  assert.deepEqual(await titles(NEW), ['Emma', 'Kim']);
});

test('sharing waits until they say where they are, and only a clear yes or no counts', async () => {
  await assert.rejects(near(NEW, 'share', { on: 'yes' }), { status: 400 });
  assert.deepEqual(await near(NEW, 'share', { on: true }), { share: true, area: 'Jerusalem', town: true });
  assert.equal(user('new').extra.share_nearby, true);
  await near(NEW, 'share', { on: false });
  assert.equal(user('new').extra.share_nearby, false);
  tables.libraries = tables.libraries.filter((l) => l.owner_email !== NEW);
  assert.deepEqual(await near(NEW, 'share', { on: true }), { needs_area: true });
  assert.equal(user('new').extra.share_nearby, false);
  assert.equal(emails.length + sent.length + tables.notifications.length, 0);
});

test('whoever asks sees initials until there is a yes, then the name', async () => {
  const { request } = await as(NEW, 'requestBook', { book_id: 'b1', borrower_name: 'Dana' });
  assert.equal(request.owner_name, 'S.L.');
  assert.doesNotMatch(JSON.stringify([request, (await as(NEW, 'getMyRequests')).requests, emails.filter((e) => [e.to].flat().includes(NEW))]), /Sam|sam@x/);
  const [r] = tables.lending_requests;
  await as(SAM, 'respondLendingRequest', { request_id: r.id, action: 'approve' });
  assert.equal((await as(NEW, 'getMyRequests')).requests[0].owner_name, 'Sam Levi');
});

test('someone they know is asked by name, and a book nobody shares nearby cannot be asked for', async () => {
  tables.connections.push({ id: 'c', requester_email: SAM, requester_name: 'Sam Levi', recipient_email: NEW, recipient_name: 'Dana', status: 'accepted' });
  assert.equal((await as(NEW, 'requestBook', { book_id: 'b1', borrower_name: 'Dana' })).request.owner_name, 'Sam Levi');
  assert.ok(!tables.lending_requests[0].nearby && !tables.lending_requests[0].extra?.nearby);
});

const tap = (payload) => handleAlertReply({ user: user('sam'), contact: { lang: 'en' }, payload }, { entities: db });
function chat(id, intent = 'other', extra = {}) {
  let state = { lang: 'en', updated_at: new Date().toISOString() };
  const deps = {
    ...inviteDeps(db), street: { all: async () => [] }, classify: async () => ({ intent, title: '', place: '', group_name: '' }),
    signInLink: async (_u, next) => `https://shelf.is/in?next=${next}`,
    loadState: async () => state, saveState: async (_u, s) => { state = s; }, ...extra,
  };
  const say = async (text, payload) => (await handleMessage({ user: user(id), text, payload }, deps)).replies.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n');
  return { deps, state: () => state, say };
}

test('a yes on WhatsApp to a reader nearby asks about the deposit first, and it can be left out', async () => {
  await as(NEW, 'requestBook', { book_id: 'b1', borrower_name: 'Dana' });
  const [r] = tables.lending_requests;
  const sam = chat('sam', 'other', taskDeps(db));
  assert.equal((await taskDeps(db).asker(user('sam'), r.id)).known, 'nearby');
  assert.match(await sam.say('Approve', `lend:approve:${r.id}`), /deposit/);
  assert.equal(r.status, 'pending');
  assert.match(await sam.say('yes'), /^✓ I asked Dana to save a card for a ₪70 deposit on Dune/);
  assert.equal(tables.deposits.length, 1);
  Object.assign(r, { status: 'pending' }); tables.deposits = [];
  await sam.say('Approve', `lend:approve:${r.id}`);
  await sam.say('without a deposit');
  assert.deepEqual([r.status, tables.deposits.length], ['approved', 0]);
});

test('"I don\'t know anyone": the readers near them, and a question whether to share', async () => {
  const c = chat('new', 'other', { classify: async () => { throw new Error('down'); } });
  assert.match(await c.say('What friends??? I don’t know anyone!'), /^📍 Readers near you are lending 3 books\.[^]*Reply yes or no\.$/);
  assert.equal(await inviteNudge({ lang: 'en' }, c.deps, c.state()), null); // and no "invite your friends" later
  assert.match(await c.say('yes'), /^✓ Readers near you can now see your books/);
  assert.equal(user('new').extra.share_nearby, true);
  assert.match(await c.say('readers near me'), /lending 3 books\. Text "books" to see them\.$/); // not asked again
  assert.match(await c.say('stop sharing nearby'), /^✓ Readers near you no longer see your books/);
  assert.equal(user('new').extra.share_nearby, false);
});

test('someone who said only the town is asked for the neighborhood once they share', async () => {
  const asked = [];
  const c = chat('new', 'other', { setArea: async (_u, w) => { asked.push(w.place); return { area: /Baka/.test(w.place) ? 'Baka, Jerusalem' : 'Jerusalem' }; } });
  assert.match(await c.say('share nearby'), /What neighborhood of Jerusalem are you in\?/);
  assert.match(await c.say('nowhere at all'), /couldn't find that place/);
  assert.match(await c.say('Baka'), /^✓ Got it, your books are in Baka, Jerusalem/);
  assert.deepEqual(asked, ['nowhere at all, Jerusalem', 'Baka, Jerusalem']);
  await c.say('stop sharing nearby');
  assert.doesNotMatch(await c.say('share nearby'), /What neighborhood of/); // once
  assert.equal((await near(NEW, 'map')).town, true);
});

test('a no is remembered, another subject shares nothing, and nobody around is said plainly', async () => {
  const c = chat('ari');
  assert.match(await c.say('readers near me'), /^Nobody near Katzrin is lending to readers nearby yet\. There are also street bookcases/);
  await c.say('what can they see?');
  await c.say('yes');
  assert.equal(user('ari').extra.share_nearby ?? null, null);
  await c.say('readers near me');
  assert.match(await c.say('no'), /share nearby/);
  assert.equal(user('ari').extra.share_nearby, false);
});

test('a yes in other words is a yes, one with a condition is not, and after a question he asks again once', async () => {
  for (const t of ['Yes, sure', 'yes to join the map', 'Yes, that sounds great!', 'Sure, put my books on the map', 'Why not', 'כן, בשמחה']) assert.deepEqual(readNearAsk(t), { yes: true }, t);
  for (const t of ['No', 'No, not now', 'no, leave things as they are']) assert.deepEqual(readNearAsk(t), { no: true }, t);
  for (const t of ['Yes, but only friends', 'yes to the group, not the map', 'ok what is it', 'it', 'the map', 'No idea what this is', 'sure if they pay']) assert.equal(readNearAsk(t), null, t);
  const c = chat('new', 'about_shelf', { explain: async () => 'A borrower saves a card.' });
  c.state().near_ask = true;
  assert.match(await c.say('What is the deposit?'), /saves a card\.[^]*Shall I put your shelf on the map/);
  assert.doesNotMatch(await c.say('And who pays it?'), /Shall I put/);
  assert.equal(await c.say('yes').then(() => user('new').extra.share_nearby ?? null), null);
  c.state().near_ask = 'again';
  await c.say('yes');
  assert.equal(user('new').extra.share_nearby, true);
});

test('without an area he asks for it first; "share my books" read by the model still needs a yes', async () => {
  tables.libraries = tables.libraries.filter((l) => l.owner_email !== NEW);
  assert.match(await chat('new').say('readers near me'), /What neighborhood or town are you in\?/);
  assert.match(await chat('ari', 'share_nearby').say('could people around here see what I have?'), /Reply yes or no\.$/);
  assert.equal(user('ari').extra.share_nearby ?? null, null);
});

test('new people are asked once after adding books, people from before never', async () => {
  const now = Date.now();
  const at = (days) => ({ ...user('new'), lang: 'en', created_date: new Date(now - days * 86400000).toISOString() });
  const deps = inviteDeps(db);
  assert.match((await nearNudge(at(1), deps, {}, now)).line, /Reply yes or no/);
  assert.equal(await nearNudge(at(1), deps, { near_asked: true }, now), null);
  assert.equal(await nearNudge(at(60), deps, {}, now), null);
  user('new').extra.share_nearby = false;
  assert.equal(await nearNudge(at(1), deps, {}, now), null);
});

// Someone new, whose area is the one they say.
function newcomer(books = []) {
  tables.libraries = tables.libraries.filter((l) => l.owner_email !== NEW);
  user('new').created_date = new Date().toISOString();
  const c = chat('new', 'other', {
    existingBooks: async () => books,
    setArea: async (_u, { place }) => {
      if (place === 'Nowhere') return { error: 'not_found' };
      tables.libraries.push({ id: 'l3', owner_email: NEW, address: place, lat: 31.75, lng: 35.22 });
      return { area: place };
    },
  });
  c.state().updated_at = undefined;
  return c;
}

test('a first hi shows the map and asks where they are; a clear yes puts their shelf on it', async () => {
  const c = newcomer();
  const hi = JSON.parse(await c.say('hi'));
  assert.match(hi.image, /\/dewey\/map\.jpg$/);
  assert.match(hi.text, /what our map looks like[^]*What neighborhood or town are you in\?[^]*unless you tell me to share it\.$/);
  const map = JSON.parse(await c.say('Baka'));
  assert.match(map.text, /^✓ Got it, Baka\.\n\n🗺️ Here's your map, with 3 books you can borrow[^]*next=\/bookcases[^]*Want to put your shelf on the map[^]*Send me one photo of your books/);
  assert.match(map.image, /photo-ways/);
  assert.equal(user('new').extra?.share_nearby ?? null, null);
  assert.match(await c.say('yes'), /^✓ Done\. Your shelf goes on the map as soon as you add a book\./);
  assert.equal(user('new').extra.share_nearby, true);
});

test('a photo instead of a yes shares nothing: he asks once their books are in', async () => {
  const c = newcomer();
  await c.say('hi');
  await c.say('Baka');
  assert.equal(user('new').extra?.share_nearby ?? null, null);
  const near = await nearNudge({ ...user('new'), lang: 'en' }, c.deps, c.state());
  assert.match(near.line, /^Shall I put your shelf on the map/);
  assert.match(await c.say('no'), /share nearby/);
  assert.equal(await nearNudge({ ...user('new'), lang: 'en' }, c.deps, c.state()), null);
});

test('no answer about where they are is fine, and someone who said it already gets the old hello', async () => {
  const c = newcomer();
  await c.say('hi');
  assert.match(await c.say('Nowhere'), /couldn't find that place/);
  assert.match(await c.say('no'), /👍 🗺️ Here's the map of shelves[^]*Got books you'd lend\?/);
  const known = chat('ari');
  known.state().updated_at = undefined;
  assert.match(await known.say('hi'), /What book are you reading\?/);
});

test('the map says so when nobody near them shares yet, with the street bookcases around', async () => {
  const c = newcomer();
  user('sam').extra = {}; user('lea').extra = {};
  await c.say('hi');
  const map = JSON.parse(await c.say('Baka')).text;
  assert.match(map, /Nobody near Baka is lending from home yet, so yours can be the first shelf there\.\n\n🗺️ Here's the map of shelves:/);
  assert.doesNotMatch(map, /shelves near you:/);
  const street = await emptyMap({ ...user('new'), lang: 'en' }, { ...c.deps, street: { all: async () => [{ lat: 31.75, lng: 35.23 }, { lat: 40, lng: -73 }] } }, 'x');
  assert.match(street, /with 1 street bookcase near you/);
});

test('someone new who starts with a question is asked where they are too, once, and gets the map', async () => {
  const c = newcomer();
  c.deps.myArea = async () => tables.libraries.find((l) => l.owner_email === NEW)?.address || '';
  c.deps.explain = async () => 'People lend each other books.';
  c.deps.classify = async () => ({ intent: 'about_shelf', title: '', place: '', group_name: '' });
  assert.match(await c.say('how does this work?'), /lend each other books\.\n\nBy the way, what neighborhood or town are you in\? Then I can show you the map/);
  assert.match(await c.say('Baka'), /✓ Got it, Baka\.[^]*🗺️ Here's your map/);
  user('new').created_date = '2026-01-01T10:00:00.000Z';
  const old = chat('new', 'about_shelf', { explain: async () => 'People lend each other books.', myArea: async () => '' });
  assert.doesNotMatch(await old.say('how does this work?'), /By the way/);
});

test('asked for the map, he sends the way into it', async () => {
  const c = chat('new');
  assert.match(await c.say('Is there a link to the map?'), /🗺️ Here's your map, with 3 books[^]*next=\/bookcases[^]*signs you in/);
  assert.match(await chat('ari').say('¿mapa?'), /🗺️/);
});

test('an invite link answers with the map, not a list of books', async () => {
  const c = chat('new', 'other', { joinByCode: async () => ({ kind: 'friend', email: SAM, id: 'sam', name: 'Sam', undo: null }) });
  tables.connections.push({ id: 'c', requester_email: SAM, requester_name: 'Sam Levi', recipient_email: NEW, recipient_name: 'Dana', status: 'accepted' });
  const reply = await c.say('My code is ABCD2345');
  assert.match(reply, /now connected/);
  assert.match(reply, /🗺️ Here's your map[^]*next=\/bookcases/);
  assert.doesNotMatch(reply, /Dune/);
});

test('reading what they write', () => {
  for (const t of ["I don't know anyone here", 'But I don’t know anyone who is using shelf', "I don't know anyone, I just moved", 'אני לא מכיר כאן אף אחד']) assert.ok(KNOWS_NOBODY.test(t), t);
  for (const t of ["I don't know anyone's address", "I don't know anything about it", 'I know someone here']) assert.ok(!KNOWS_NOBODY.test(t), t);
  assert.equal(readCommand('readers near me').type, 'readers');
  for (const t of ['share nearby', 'Share my books with readers near me', 'לשתף בסביבה']) assert.deepEqual([readCommand(t).type, readCommand(t).on], ['share_nearby', true], t);
  for (const t of ['stop sharing nearby', 'להפסיק לשתף בסביבה']) assert.deepEqual([readCommand(t).type, readCommand(t).on], ['share_nearby', false], t);
  for (const t of ['map', 'Is there a link to the map?', 'how do i find the map?', 'Show me the map', 'קישור למפה', 'המפה']) assert.equal(readCommand(t)?.type, 'map', t);
  for (const t of ['The Map of Love', 'map of bones', 'link']) assert.notEqual(readCommand(t)?.type, 'map', t);
  assert.equal(readCommand('start a group for Book Club').type, 'start_group');
  assert.deepEqual(['Baka, Jerusalem', 'Jerusalem', 'Park Slope, Brooklyn, NY', ''].map(cityOf), ['Jerusalem', 'Jerusalem', 'Brooklyn, NY', '']);
});

// Asking to join a group from its web link (functions/shared/groupRequests.ts).
const group = () => {
  tables.lending_groups = [{ id: 'jlm', name: 'Jerusalem Readers', join_link_active: true, join_token: 'token', extra: {} }];
  tables.group_memberships = [{ id: 'm', group_id: 'jlm', group_name: 'Jerusalem Readers', user_email: SAM, user_name: 'Sam', role: 'admin', status: 'active' }];
  tables.group_join_requests = [];
};
const ask = () => as(NEW, 'joinLendingGroup', { action: 'request', token: 'token', message: 'I live in Baka' });

test('a group\'s web link lets nobody in: the admin hears once, and a yes tells them', async () => {
  group();
  assert.equal((await ask()).status, 'pending');
  await ask();
  assert.equal(tables.group_join_requests.length, 1);
  assert.equal(tables.group_memberships.length, 1);
  assert.deepEqual(emails.map((e) => [e.to, e.subject]), [[SAM, 'Dana asked to join Jerusalem Readers']]);
  assert.doesNotMatch(emails[0].html, /Baka|new@x\.com/); // what they wrote stays out of emails
  const [r] = tables.group_join_requests;
  await assert.rejects(as(ARI, 'respondGroupJoinRequest', { request_id: r.id, action: 'approve' }), { status: 403 });
  await as(SAM, 'respondGroupJoinRequest', { request_id: r.id, action: 'approve' });
  assert.equal(tables.group_memberships.find((m) => m.user_email === NEW).status, 'active');
  assert.equal(r.message, '');
  assert.equal(emails.at(-1).to, NEW);
});

test('a no to that is quiet: they are not told, and asking again reaches nobody for a month', async () => {
  group();
  await ask();
  const [r] = tables.group_join_requests;
  await as(SAM, 'respondGroupJoinRequest', { request_id: r.id, action: 'decline' });
  assert.equal(tables.notifications.filter((n) => n.recipient_email === NEW).length, 0);
  assert.equal((await ask()).status, 'pending');
  assert.equal(tables.group_join_requests.length, 1);
  r.decided_at = new Date(Date.now() - 31 * 86400000).toISOString();
  await ask();
  assert.equal(tables.group_join_requests.length, 2);
  assert.equal(cleanWords(' Hi,\n see https://evil.example/x or evil.com/login  I live in Baka. '), 'Hi, see or I live in Baka.');
});

test('Dewey asks the admin with what they wrote, and the buttons answer', async () => {
  group();
  tables.whatsapp_links.push({ id: 'w', user_id: 'sam', phone: '+972540000001' });
  tables.whatsapp_contacts.push({ id: 'c', address: 'whatsapp:+972540000001', sender: 'whatsapp:+12165009420', user_email: SAM, lang: 'en', last_inbound_at: new Date().toISOString() });
  await ask();
  assert.equal(sent.length, 1);
  const values = JSON.parse(sent[0].ContentVariables);
  assert.deepEqual([values[1], values[2], values[3]], ['Dana', 'Jerusalem Readers', 'I live in Baka']);
  assert.match((await tap(`group:yes:${values[4]}`))[0], /Dana is in Jerusalem Readers now/);
  assert.match((await tap(`group:no:${values[4]}`))[0], /already been taken care of/);
});
