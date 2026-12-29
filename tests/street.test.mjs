// Dewey and books from street bookcases (server/agent/street.js), and telling people that a book
// they asked for was left at one (functions/shared/streetWishes.ts).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY = 'test';
delete process.env.TWILIO_ACCOUNT_SID;
await import('../server/client.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { readSticker } = await import('../server/agent/street.js');
const { foundBook } = await import('../src/lib/dewey.js');
const { tellWishers } = await import('../server/shared/streetWishes.js');
const { say } = await import('../server/agent/lang.js');

const CASES = [
  { id: 'c1', name: 'Bialik Square', name_he: 'כיכר ביאליק', city: 'Tel Aviv', city_he: 'תל אביב', lat: 32.0727, lng: 34.7717 },
  { id: 'c2', name: 'Meir Garden', name_he: 'גן מאיר', address: 'King George 35', city: 'Tel Aviv', city_he: 'תל אביב', lat: 32.0733, lng: 34.7738 },
  { id: 'c3', name: 'Levinsky Garden', city: 'Tel Aviv', lat: 32.057, lng: 34.778 },
];

// photos: what each photo shows, { codes, isbns, books }
function chat({ user = {}, full = false, photos = {}, put } = {}) {
  let state = {}, time = Date.now();
  const did = [], recorded = [], searched = [], looked = [];
  const deps = {
    now: () => new Date(time),
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    record: async (_u, e) => { recorded.push(e); },
    classify: async () => ({ intent: 'unclear' }),
    findBooks: async (_u, q) => { searched.push(q.title); return { mine: [], elsewhere: 0 }; },
    availableBooks: async () => ({ total: 0, books: [], alone: true }),
    setArea: async () => { throw new Error('a location for a bookcase is never their area'); },
    street: {
      find: async (code) => (code === '7K3M9QX' ? { code, title: 'Dune' } : code.startsWith('NEW') ? { code, title: '' } : null),
      took: async (code) => { did.push(['took', code]); return !full; },
      left: async (code, id) => { did.push(['left', code, id]); return !full; },
      all: async () => CASES,
      codesIn: async (images) => images.flatMap((i) => photos[i].codes || []),
      isbnsIn: async (images) => images.flatMap((i) => photos[i].isbns || []),
      put: async (_u, code, book) => { did.push(['put', code, book.isbn || book.title]); return full ? false : put?.(code, book) || { status: 'saved', title: 'Emma' }; },
    },
    identify: async (i) => { looked.push(i); return { books: photos[i].books || [], unreadable: 0, image: i }; },
    lookupIsbn: async () => [], searchBooks: async () => [], existingBooks: async () => [], loadStickers: async () => [],
  };
  const send = async (text, more = {}) => {
    time += 60000;
    return (await handleMessage({ user: { id: 'u', email: 'me@example.com', ...user }, text, ...more }, deps)).replies.join('\n');
  };
  return { send, did, looked, recorded, searched, state: () => state, wait: (days) => { time += days * 86400000; } };
}

test('a code is read from the page\'s message, and from nothing else', () => {
  assert.equal(readSticker('Hi Dewey! I found Dune #7K3M9QX'), '7K3M9QX');
  assert.equal(readSticker('https://shelf.is/b/7k3m9qx'), '7K3M9QX');
  for (const text of ['#bookclub', 'the #7K3M9QXX tag', '7K3M9QX', '#1234567']) assert.equal(readSticker(text), null, text);
});

test('took it, and weeks later left it', async () => {
  const c = chat();
  assert.match(await c.send('Hi Dewey! I found Dune at a street bookcase #7K3M9QX'), /^Nice find! 📖\n\nDid you take the book/);
  assert.match(await c.send('I took it'), /Enjoy the book!/);
  c.wait(20);
  assert.match(await c.send('I left it'), /Which bookcase\?/);
  const list = await c.send('', { location: { lat: 32.073, lng: 34.774 } });
  assert.match(list, /1\. Meir Garden, King George 35, Tel Aviv \(\d+ m\)\n2\. Bialik Square/);
  assert.match(await c.send('2'), /it's at Bialik Square now/);
  assert.deepEqual(c.did, [['took', '7K3M9QX'], ['left', '7K3M9QX', 'c1']]);
  // What they typed can be a street, and where they were is nobody's business.
  assert.deepEqual([...new Set(c.recorded.map((r) => r.text))], ['[street bookcase]']);
  assert.doesNotMatch(JSON.stringify(c.state()), /32\.07/);
});

test('one message can say where it was left', async () => {
  const c = chat();
  await c.send('Hi #7K3M9QX');
  assert.match(await c.send('I left it at Meir Garden'), /it's at Meir Garden now/);
  assert.deepEqual(c.did, [['left', '7K3M9QX', 'c2']]);
});

test('a typed place is asked about when several fit, and an unknown one is said', async () => {
  const c = chat();
  await c.send('Hi #7K3M9QX');
  await c.send('I left it');
  assert.match(await c.send('Nowhere Street'), /couldn't find a bookcase there/);
  assert.match(await c.send('Tel Aviv'), /Which one\? Reply with a number\.\n1\. /);
  assert.equal(c.did.length, 0);
});

test('the nearest bookcases, when they share where they are', async () => {
  const c = chat();
  await c.send('Hi #7K3M9QX');
  assert.match(await c.send('', { location: { lat: 32.073, lng: 34.774 } }), /The nearest street bookcases:\n1\. Meir Garden/);
  assert.equal(c.did.length, 0);
});

test('a location on its own gets the nearest bookcases, and is never saved', async () => {
  const c = chat();
  assert.match(await c.send('', { location: { lat: 32.073, lng: 34.774 } }), /The nearest street bookcases:\n1\. Meir Garden/);
  assert.match(await c.send('', { location: { lat: 40.73, lng: -73.99 } }), /no bookshelves near you on the map yet/);
  assert.doesNotMatch(JSON.stringify([c.state(), c.recorded]), /32\.07|40\.73/);
});

test('a title after the sticker is a book they want', async () => {
  const c = chat();
  await c.send('Hi #7K3M9QX');
  await c.send('Piranesi');
  assert.deepEqual(c.searched, ['Piranesi']);
});

test('"I took it" means nothing without a sticker, or after two months', async () => {
  const c = chat();
  await c.send('I took it');
  await c.send('Hi #7K3M9QX');
  c.wait(61);
  await c.send('I took it');
  assert.equal(c.did.length, 0);
});

test('a sticker with too much for one day says so', async () => {
  const c = chat({ full: true });
  await c.send('Hi #7K3M9QX');
  assert.match(await c.send('I took it'), /busy day/);
});

test('an unknown code', async () => {
  assert.match(await chat().send('Hi #7K3M9QY'), /don't know that sticker/);
});

const WROTE = {
  he: ['לקחתי אותו', 'השארתי אותו', 'השארתי אותו בגן מאיר'], ar: ['أخذته', 'تركته', 'تركته في Meir Garden'], es: ['me lo llevé', 'lo dejé', 'lo dejé en Meir Garden'],
  fr: ["je l'ai pris", "je l'ai laissé", "je l'ai laissé à Meir Garden"], de: ['mitgenommen', 'dagelassen', 'im Meir Garden dagelassen'], hi: ['ले लिया', 'छोड़ दिया', 'Meir Garden में छोड़ दिया'],
  pt: ['levei', 'deixei', 'deixei em Meir Garden'], zh: ['拿走了', '放回了', '放在Meir Garden了'],
};
for (const [lang, [took, left, at]] of Object.entries(WROTE)) {
  test(`the page's message and the answers work in ${lang}`, async () => {
    for (const title of ['Dune', '']) assert.match(await chat().send(foundBook('7K3M9QX', title, lang)), new RegExp(say(lang, 'Nice find! 📖')), title);
    const c = chat();
    await c.send(foundBook('7K3M9QX', '', lang));
    assert.equal(await c.send(took), say(lang, 'Enjoy the book! When you\'ve finished, leave it at any street bookcase and write "I left it".'));
    assert.equal(await c.send(left), say(lang, 'Which bookcase? Share your location here, or type the street and the town.'));
    await c.send(at);
    assert.deepEqual(c.did, [['took', '7K3M9QX'], ['left', '7K3M9QX', 'c2']]);
  });
}

const EMMA = '9780141439587';
const SHOTS = {
  both: { codes: ['NEW2222'], isbns: [EMMA] }, sticker: { codes: ['NEW2222'] }, next: { codes: ['NEW3333'], isbns: [EMMA] }, used: { codes: ['7K3M9QX'], isbns: [EMMA] }, known: { codes: ['7K3M9QX'] },
  barcode: { isbns: [EMMA] }, two: { codes: ['NEW2222', 'NEW3333'] }, cover: { books: [{ title: 'Emma', author: 'Jane Austen', confidence: 'high' }] },
  blurry: { books: [{ title: 'Em', confidence: 'low' }] }, pile: { isbns: [EMMA, '9780441013593'], books: [{ isbn: EMMA, title: 'Emma', confidence: 'high' }, { isbn: '9780441013593', title: 'Dune', confidence: 'high' }] },
};
const shots = (more) => { const c = chat({ photos: SHOTS, ...more }); return { ...c, photo: (...names) => c.send('', { images: names }) }; };

test('one photo with a new sticker and the barcode, then where it is', async () => {
  const c = shots();
  assert.match(await c.photo('both'), /^✓ "Emma" is on the sticker\. Which bookcase is it at\?/);
  assert.match(await c.send('Meir Garden'), /it's at Meir Garden now/);
  assert.deepEqual(c.did, [['put', 'NEW2222', EMMA], ['left', 'NEW2222', 'c2']]);
  assert.deepEqual(c.looked, []);
  // The next book is at the same place, unless they say otherwise.
  assert.match(await c.photo('next'), /at Meir Garden like the last one/);
  assert.match(await c.send('Bialik Square'), /it's at Bialik Square now/);
  assert.deepEqual(c.did.slice(2), [['put', 'NEW3333', EMMA], ['left', 'NEW3333', 'c2'], ['left', 'NEW3333', 'c1']]);
});

test('the sticker first, then the barcode, the cover or the title', async () => {
  for (const next of ['barcode', 'cover', null]) {
    const c = shots();
    assert.match(await c.photo('sticker'), /^Got the sticker/);
    assert.match(next ? await c.photo(next) : await c.send('Emma'), /"Emma" is on the sticker/);
    assert.deepEqual(c.did, [['put', 'NEW2222', next === 'barcode' ? EMMA : 'Emma']]);
  }
  const c = shots();
  await c.photo('sticker');
  assert.match(await c.photo('blurry'), /couldn't read which book/);
  assert.match(await c.photo('barcode'), /"Emma" is on the sticker/);
});

test('"never mind" and questions are not titles, and a sticker waits an hour', async () => {
  for (const text of ['never mind', 'how does this work', 'thanks']) {
    const c = shots();
    await c.photo('sticker');
    await c.send(text);
    assert.deepEqual(c.did, [], text);
  }
  const c = shots();
  await c.photo('sticker');
  c.wait(1);
  await c.photo('barcode').catch(() => {});
  assert.deepEqual(c.did, []);
});

test('a sticker in another book, two stickers, and one that is known', async () => {
  const c = shots({ put: () => ({ status: 'used', title: 'Dune' }) });
  assert.match(await c.photo('used'), /already in "Dune"\. Take another/);
  assert.match(await c.photo('two'), /One book at a time/);
  assert.match(await c.photo('known'), /Nice find!/);
});

test('photos without a sticker go where they always did', async () => {
  const c = shots();
  await c.photo('pile').catch(() => {});
  assert.ok(c.looked.includes('pile'));
  await c.photo('sticker');
  await c.photo('pile').catch(() => {});
  assert.deepEqual(c.did, []);
});

const NOON = new Date('2026-12-29T10:00:00Z'); // a Tuesday, noon in Israel
function wishers({ users, libraries = [], wishes }) {
  const emails = [];
  globalThis.fetch = async (url, init) => { if (String(url).includes('resend')) emails.push(JSON.parse(init.body)); return Response.json({}); };
  const T = { User: users, Library: libraries, BookWish: wishes, WhatsappLink: [], WhatsappContact: [] };
  const table = (name) => ({
    filter: async (q) => (T[name] || []).filter((r) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : (r[k] ?? null) === v))),
    list: async () => T[name] || [], get: async (id) => (T[name] || []).find((r) => r.id === id),
    update: async (id, d) => Object.assign(T[name].find((r) => r.id === id), d), create: async (d) => d,
  });
  const entities = new Proxy({}, { get: (_t, name) => table(name) });
  return { api: { asServiceRole: { entities } }, emails };
}
const user = (n, more) => ({ id: n, email: `${n}@example.com`, full_name: n, locale: 'en', zone_guess: 'Asia/Jerusalem', ...more });
const wish = (n, title = 'Dune') => ({ id: `w-${n}`, user_email: `${n}@example.com`, title, author: '', found_at: null });
const sticker = { id: 's1', title: 'Dune', author: 'Frank Herbert' };

test('whoever asked for the book hears where it is, once, and the wish stays', async () => {
  const wishes = [wish('dana'), wish('noa', 'Emma')];
  const { api, emails } = wishers({ users: [user('dana'), user('noa')], wishes });
  assert.equal(await tellWishers(api, sticker, CASES[1], NOON), 1);
  assert.equal(await tellWishers(api, sticker, CASES[1], NOON), 0);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, 'dana@example.com');
  assert.match(emails[0].html, /Meir Garden/);
  assert.equal(wishes[0].found_at, null);
});

test('nobody hears about one far away, at night, on Shabbat, or without a title', async () => {
  const far = { id: 'l', owner_email: 'dana@example.com', category: 'home', address: 'Haifa', lat: 32.8, lng: 35 };
  const run = async (o, s = sticker, at = NOON) => { const w = wishers({ users: [user('dana')], wishes: [wish('dana')], ...o }); await tellWishers(w.api, s, CASES[1], at); return w.emails.length; };
  assert.equal(await run({}), 1);
  assert.equal(await run({ libraries: [far] }), 0);
  assert.equal(await run({}, sticker, new Date('2026-12-29T23:00:00Z')), 0);
  assert.equal(await run({}, sticker, new Date('2027-01-02T10:00:00Z')), 0);
  assert.equal(await run({}, { id: 's1', title: '' }), 0);
  assert.equal(await run({ users: [user('dana', { disabled: true })] }), 0);
});
