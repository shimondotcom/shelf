// Where books are: who may see what (functions/shared/area.ts), and "who has books near me?"
// in the chat (server/agent/near.js).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // Deno.env
const { findArea, placesFor, saveArea } = await import('../server/shared/area.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { parseInbound } = await import('../server/agent/channels/twilio.js');
const { NEAR_ME, readArea } = await import('../server/agent/near.js');

const part = (long_name, ...types) => ({ long_name, short_name: long_name === 'United States' ? 'US' : long_name === 'New York State' ? 'NY' : long_name, types });
const ISRAEL = part('Israel', 'country');
const JERUSALEM = part('Jerusalem', 'locality');
const BAKA = part('Baka', 'neighborhood');
const result = (types, address_components, lat, lng) => ({ types, address_components, geometry: { location: { lat, lng } } });
const google = (answers) => {
  const asked = [];
  globalThis.fetch = async (url) => {
    const q = new URL(url).searchParams;
    asked.push(q.get('address') || q.get('latlng'));
    const r = answers(q);
    return Response.json(r === 'DENIED' ? { status: 'REQUEST_DENIED', results: [] } : { status: r ? 'OK' : 'ZERO_RESULTS', results: r ? [r] : [] });
  };
  return asked;
};

test('a street address becomes its neighborhood, with the neighborhood\'s centre', async () => {
  const asked = google((q) => (q.get('address').startsWith('12 ')
    ? result(['street_address'], [part('12', 'street_number'), part('Bethlehem Road', 'route'), BAKA, JERUSALEM, ISRAEL], 31.7561234, 35.2219876)
    : result(['neighborhood', 'political'], [BAKA, JERUSALEM, ISRAEL], 31.7581, 35.2163)));
  assert.deepEqual(await findArea({ place: '12 Bethlehem Road' }), { name: 'Baka, Jerusalem', lat: 31.76, lng: 35.22 });
  assert.equal(asked[1], 'Baka, Jerusalem, Israel');
});

test('a shared location is blurred before it is looked up', async () => {
  const asked = google(() => result(['locality'], [JERUSALEM, ISRAEL], 31.7683, 35.2137));
  assert.equal((await findArea({ lat: 31.7561234, lng: 35.2219876 })).name, 'Jerusalem');
  assert.deepEqual(asked, ['31.756,35.222']);
});

test('a country or nonsense is no area, a state tells towns apart, and a failure is not "not found"', async () => {
  google(() => result(['country'], [ISRAEL], 31, 35));
  assert.equal(await findArea({ place: 'Israel' }), null);
  google(() => null);
  assert.equal(await findArea({ place: 'qqqq' }), null);
  google(() => result(['locality'], [part('Springfield', 'locality'), part('New York State', 'administrative_area_level_1'), part('United States', 'country')], 1, 2));
  assert.equal((await findArea({ place: 'Springfield' })).name, 'Springfield, NY');
  google(() => 'DENIED');
  await assert.rejects(findArea({ place: 'Baka' }));
});

test('moving around is limited, and forgetting always works', async () => {
  google(() => result(['locality'], [JERUSALEM, ISRAEL], 31.77, 35.21));
  let user = { id: 'u' }, lib = {};
  const entities = {
    User: { get: async () => user, update: async (_id, d) => { user = { ...user, ...d }; } },
    Library: { update: async (_id, d) => { lib = { ...lib, ...d }; } },
  };
  for (let i = 0; i < 10; i++) assert.deepEqual(await saveArea(entities, user, { id: 'l' }, { place: 'x' }, 'en', 1000), { area: 'Jerusalem' });
  assert.deepEqual(await saveArea(entities, user, { id: 'l' }, { place: 'x' }, 'en', 1000), { error: 'too_many' });
  assert.deepEqual(await saveArea(entities, user, { id: 'l' }, { place: '' }, 'en', 1000), { area: '' });
  assert.deepEqual(lib, { address: '', lat: null, lng: null });
  assert.deepEqual(await saveArea(entities, user, { id: 'l' }, { place: 'x' }, 'en', 1000 + 25 * 3600000), { area: 'Jerusalem' });
});

const lib = (id, address, lat, lng, more) => ({ id, owner_email: `${id}@x.com`, address, lat, lng, ...more });
const LIBS = [
  lib('me', 'Rehavia, Jerusalem', 31.77, 35.21),
  lib('far', 'Haifa', 32.79, 34.99),
  lib('friend', 'Baka, Jerusalem', 31.76, 35.22),
  lib('stranger', 'Katamon, Jerusalem', 31.76, 35.21),
  lib('away', 'Tel Aviv', 32.08, 34.78),
  lib('quiet', '', null, null),
];

test('friends see the area, people in a group only whether it is near', () => {
  const { area, places } = placesFor(LIBS, 'me@x.com', ['FRIEND@x.com', 'far@x.com', 'quiet@x.com']);
  assert.equal(area, 'Rehavia, Jerusalem');
  assert.deepEqual([places.get('friend').area, places.get('friend').near], ['Baka', true]);
  assert.deepEqual([places.get('far').area, places.get('far').near], ['Haifa', false]);
  assert.deepEqual(places.get('stranger'), { area: '', near: true, far: false, near_rank: 1000 });
  assert.deepEqual(places.get('away'), places.get('quiet'));
  assert.ok(places.get('friend').near_rank < 1000 && places.get('far').near_rank < 3000);
  assert.ok(!places.has('me'));
  assert.equal(JSON.stringify([...places]).includes('31.'), false);
});

test('someone who has not said where they are learns nothing about strangers', () => {
  const { area, places } = placesFor(LIBS.filter((l) => l.id !== 'me'), 'me@x.com', ['friend@x.com']);
  assert.equal(area, '');
  assert.equal(places.get('friend').area, 'Baka, Jerusalem');
  assert.deepEqual(places.get('stranger'), places.get('quiet'));
});

const NEAR = [{ who: 'Maya', area: 'Baka', group_name: '', near: true, count: 12 }, { who: 'Yossi', area: '', group_name: 'Book club', near: true, count: 1 },
  { who: 'Dan', area: 'Haifa', group_name: '', near: false, count: 3 }, { who: 'Ron', area: '', group_name: '', near: false, count: 3 }];
function chat({ area = '', people = NEAR, state = {}, classify = () => ({ intent: 'nearby' }), ...extra } = {}) {
  const c = { set: [], events: [], area, searched: [], state: () => state };
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, record: async (_u, e) => c.events.push(e),
    classify: async (t) => ({ title: '', place: '', ...classify(t) }),
    nearby: async () => ({ area: c.area, alone: false, people }),
    myArea: async () => c.area,
    setArea: async (_u, w) => { c.set.push(w); if (w.place === 'Nowhere') return { error: 'not_found' }; c.area = w.place === '' ? '' : 'Baka, Jerusalem'; return { area: c.area }; },
    findBooks: async (_u, q) => { c.searched.push(q.title); return { mine: [], elsewhere: 0 }; },
    ...extra,
  };
  c.say = async (text, more = {}) => (await handleMessage({ user: { id: 'u', email: 'd@x.com', full_name: 'Dana' }, text, ...more }, deps)).replies[0];
  return c;
}

test('he asks where they are once, then answers what they asked', async () => {
  const c = chat();
  assert.match(await c.say('Which of my friends have libraries near me'), /What neighborhood or town/);
  const answer = await c.say('12 Bethlehem Road');
  assert.match(answer, /^✓ Got it, your books are in Baka, Jerusalem\./);
  assert.match(answer, /• Maya \(Baka\): 12 books\n• Yossi \(Book club\): 1 book\n1 other friend hasn't/);
  assert.doesNotMatch(answer, /Dan|Haifa/);
  assert.deepEqual(c.set, [{ place: '12 Bethlehem Road' }]);
  assert.doesNotMatch(JSON.stringify([c.events, c.state()]), /Bethlehem/); // the street isn't kept
  assert.match(await c.say('who has books near me?'), /^📍 Near you/);
  assert.deepEqual(c.searched, []);
});

test('a WhatsApp location works, and its address text is never read', async () => {
  const inbound = parseInbound({ From: 'whatsapp:+1', Latitude: '31.75', Longitude: '35.22', Address: '12 Bethlehem Road', Body: '12 Bethlehem Road' });
  assert.deepEqual([inbound.text, inbound.location], ['', { lat: 31.75, lng: 35.22 }]);
  assert.equal(parseInbound({ Body: 'hi' }).location, null);
  const c = chat({ state: { area_ask: { then: 'nearby' } } });
  assert.match(await c.say('', { location: inbound.location }), /Got it[^]*Near you/);
});

test('nobody nearby: the closest friend, never a stranger', async () => {
  const c = chat({ area: 'Eilat', people: NEAR.slice(2).concat({ who: 'Zed', area: '', group_name: 'Club', near: false, count: 2 }) });
  assert.equal(await c.say('who is near me here'), "Nobody you know has books near Eilat yet. The closest is Dan, in Haifa.\n1 other friend hasn't told me where their books are.");
});

test('a place he cannot find is asked for once more, and no means no', async () => {
  const c = chat({ state: { area_ask: { then: null } } });
  assert.match(await c.say('Nowhere'), /couldn't find/);
  assert.ok(c.state().area_ask);
  await c.say('Nowhere');
  assert.equal(c.state().area_ask, null);
  const n = chat({ state: { area_ask: { then: null } } });
  assert.equal(await n.say('no thanks'), '👍');
  assert.deepEqual(n.set, []);
});

test('something else instead of a place is taken for what it is', async () => {
  const c = chat({ state: { area_ask: { then: 'nearby' } }, classify: () => ({ intent: 'other' }) });
  await c.say('who has Dune?');
  assert.deepEqual([c.searched, c.set], [['Dune'], []]);
});

test('they can say where they live in a sentence, ask, and have it forgotten', async () => {
  const c = chat({ classify: (t) => (/live/.test(t) ? { intent: 'set_area', place: 'Baka' } : /forget/.test(t) ? { intent: 'forget_area' } : { intent: 'set_area' }) });
  assert.match(await c.say('I live in Baka these days'), /Got it/);
  assert.match(await c.say('where do you think I am'), /^Your books are in Baka, Jerusalem\./);
  assert.match(await c.say('please forget where I am'), /forgotten/);
  assert.equal(c.area, '');
});

test('who has a book: friends with their area, group members only "near you"', async () => {
  const one = (o) => chat({ findBooks: async () => ({ mine: [{ book_id: 'b', title: 'Dune', status: 'available', ...o }], elsewhere: 0 }) }).say('who has Dune?');
  assert.match(await one({ owner: 'Maya', source: 'friend', area: 'Baka', near: true }), /Maya \(Baka\) has Dune/);
  assert.match(await one({ owner: 'Yossi', source: 'group', group_name: 'Club', area: '', near: true }), /Yossi \(Club, near you\) has Dune/);
  assert.match(await one({ owner: 'Ron', source: 'friend', area: '', near: false }), /Ron has Dune/);
});

test('reading a place', () => {
  assert.ok(NEAR_ME.test('books near me') && NEAR_ME.test('ספרים לידי') && !NEAR_ME.test('Near to the Wild Heart'));
  const ask = { then: null };
  assert.deepEqual(readArea('Baka, Jerusalem', ask), { place: 'Baka, Jerusalem' });
  for (const t of ['why do you ask?', 'thanks', '👍', '']) assert.equal(readArea(t, ask), null, t);
  assert.equal(readArea('Baka', null), null);
});

test('far: only a friend known to be in another city, never someone from a group', () => {
  const far = (libs, friends) => { const { places, apart } = placesFor(libs, 'me@x.com', friends); return [[...places].filter(([, p]) => p.far).map(([id]) => id), apart]; };
  assert.deepEqual(far(LIBS, ['friend@x.com', 'far@x.com', 'quiet@x.com']), [['far'], false]); // 'away' is as far, but only in a group
  const nextTown = [LIBS[0], lib('friend', 'Beit Shemesh', 31.75, 34.99)]; // about 20 km
  assert.deepEqual(far(nextTown, ['friend@x.com']), [[], false]);
  // Without an area of their own nothing is far, but saying it would help when friends are spread out.
  const noArea = LIBS.filter((l) => l.id !== 'me');
  assert.deepEqual(far(noArea, ['friend@x.com', 'far@x.com']), [[], true]);
  assert.deepEqual(far(noArea, ['friend@x.com']), [[], false]);
});

// A small database: me in Jerusalem, Maya nearby, Noa in New York, and Gil in New York too, from a group.
const EMAIL = (n) => `${n}@x.com`;
function world(libraries = [lib('me', 'Jerusalem', 31.77, 35.21), lib('maya', 'Baka, Jerusalem', 31.76, 35.22), lib('noa', 'New York, NY', 40.71, -74.01), lib('gil', 'New York, NY', 40.71, -74.01)]) {
  const has = (v, want) => (want && typeof want === 'object' ? want.$in.includes(v) : v === want);
  const table = (rows) => ({ list: async () => rows, get: async (id) => rows.find((r) => r.id === id), filter: async (q) => rows.filter((r) => Object.entries(q).every(([k, v]) => has(r[k], v))) });
  const book = (id, who) => ({ id, title: `Book ${id}`, status: 'available', library_id: who, owner_email: EMAIL(who), created_date: '2026-12-20' });
  return {
    Library: table(libraries),
    Connection: table(['maya', 'noa'].map((n) => ({ id: n, status: 'accepted', requester_email: EMAIL('me'), recipient_email: EMAIL(n) }))),
    Book: table([book('1', 'maya'), book('2', 'noa'), book('3', 'noa'), book('4', 'gil')]),
    User: table(['me', 'maya', 'noa', 'gil'].map((n) => ({ id: n, email: EMAIL(n), full_name: n }))),
    GroupMembership: table(['me', 'noa', 'gil'].map((n) => ({ id: `g${n}`, group_id: 'g', group_name: 'Club', user_email: EMAIL(n), status: 'active' }))),
    LendingGroup: table([{ id: 'g', name: 'Club' }]),
  };
}
const ME = { id: 'me', email: EMAIL('me') };
const ids = ({ books }) => books.map((b) => b.book_id).sort();

test('books to borrow leave out friends in other cities, and count group members the same either way', async () => {
  const { availableBooks } = await import('../server/shared/invites.js');
  const all = await availableBooks(world(), ME);
  assert.deepEqual([ids(all), all.total, all.far], [['1', '4'], 2, 2]); // Gil is as far, and nothing says so
  assert.doesNotMatch(JSON.stringify(all), /New York/);
  assert.deepEqual(ids(await availableBooks(world(), ME, { group: { id: 'g', name: 'Club' } })), ['4']);
  const noa = await availableBooks(world(), ME, { friend: EMAIL('noa') });
  assert.deepEqual([ids(noa), noa.away], [['2', '3'], 'New York, NY']);
  // Nobody has said where they are: everything as before.
  const unknown = await availableBooks(world([]), ME);
  assert.deepEqual([ids(unknown), unknown.far], [['1', '2', '3', '4'], 0]);
});

test('the weekly list of new books leaves them out too', async () => {
  const { loadNews } = await import('../server/shared/newBooks.js');
  const events = ['1', '2', '3'].map((book_id) => ({ recipient_email: EMAIL('me'), payload: { book_id } }));
  assert.deepEqual((await loadNews(world(), events))(EMAIL('me')).map((b) => b.book_id), ['1']);
  assert.equal((await loadNews(world([]), events))(EMAIL('me')).length, 3);
});

test('a title only a faraway friend has: he says so and offers to look out for a closer copy', async () => {
  const NOA = { book_id: 'n', title: 'Dune', author: 'Frank Herbert', owner: 'Noa', source: 'friend', status: 'available', area: 'New York, NY', far: true };
  const MAYA = { ...NOA, book_id: 'm', owner: 'Maya', area: 'Baka', near: true, far: false };
  const wishes = [];
  const c = (mine, more) => chat({ findBooks: async () => ({ mine, elsewhere: 0 }), addWish: async (_u, w) => wishes.push(w.title), ...more });
  const one = c([NOA]);
  assert.equal(await one.say('who has Dune?'), "📚 Noa (New York, NY) has Dune, but it's too far away to pick up. Want me to tell you when someone closer has it?");
  assert.match(await one.say('yes'), /^✓ I'll tell you/);
  assert.deepEqual(wishes, ['Dune']);
  assert.match(await c([NOA, MAYA]).say('who has Dune?'), /^📚 Maya \(Baka\) has Dune\. Want me to ask/);
  const wish = c([NOA], { classify: () => ({ intent: 'wish', title: 'Dune' }) });
  assert.match(await wish.say('tell me when someone has Dune'), /too far away to pick up\. ✓ I'll tell you when someone closer has it\.$/);
  const guessed = c([], { matchBooks: async () => [{ ...NOA, name: 'Dune' }] });
  assert.match(await guessed.say('who has the Doon book?'), /^📚 I think you mean Dune\. Noa \(New York, NY\) has it, but it's too far/);
});
