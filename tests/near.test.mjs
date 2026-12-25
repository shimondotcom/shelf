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
  assert.deepEqual(places.get('stranger'), { area: '', near: true, near_rank: 1000 });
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
