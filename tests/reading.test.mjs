// What people are reading and their page: the rules (functions/shared/reading.ts) and what
// Dewey says (server/agent/reading.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { listReading, saveReading, streakOf, dayOf } = await import('../server/shared/reading.js');
const { handleMessage } = await import('../server/agent/conversation.js');
const { nudgeDay, saysDaily, readTime, sureZone, weekDay, zoneAt } = await import('../server/shared/nudges.js');
const { readReading, firstName } = await import('../server/agent/reading.js');
const { alertCommand } = await import('../server/agent/alerts.js');
const { toEnglish } = await import('../server/agent/words.js');
const { REPLIES } = await import('../server/agent/lang.js');

const ME = { id: 'u', email: 'Me@example.com', phone_number: '+972541234567' };
const at = (day, time = '12:00') => new Date(`2026-12-${day}T${time}:00Z`);

function fakeDb(books = []) {
  const tables = { Book: books.map((b) => ({ owner_email: 'me@example.com', status: 'available', ...b })), Reading: [] };
  const fits = (r, q) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : r[k] === v));
  const table = (name) => ({
    filter: async (q) => tables[name].filter((r) => fits(r, q)).map((r) => ({ ...r })),
    create: async (d) => { const r = { id: `r${tables[name].length + 1}`, ...d }; tables[name].push(r); return { ...r }; },
    update: async (id, d) => ({ ...Object.assign(tables[name].find((r) => r.id === id), d) }),
  });
  return { Book: table('Book'), Reading: table('Reading'), tables };
}
const SHELF = () => [
  { id: 'b1', title: 'Sapiens: A Brief History', author: 'Harari', pages: 464 },
  { id: 'b2', title: 'Diary', status: 'personal', only_me: true, pages: 100 },
  { id: 'b3', title: 'Ulysses', owner_email: 'noa@example.com', borrower_email: 'me@example.com', status: 'checked_out', pages: 700 },
  { id: 'b4', title: 'Secret', owner_email: 'noa@example.com', status: 'available', pages: 300 },
];
const status = (db, id) => db.tables.Book.find((b) => b.id === id).status;

test('reading your own book holds it, and finishing frees it', async () => {
  const db = fakeDb(SHELF());
  const r = await saveReading(db, ME, { action: 'update', book_id: 'b1', page: 116 }, at(20));
  assert.deepEqual([r.item.percent, r.marked, r.started], [25, true, true]);
  assert.equal(status(db, 'b1'), 'personal');
  const next = await saveReading(db, ME, { action: 'update', book_id: 'b1', page: 150 }, at(21));
  assert.deepEqual([next.gained, next.streak, next.marked, next.started], [34, 2, false, false]);
  const done = await saveReading(db, ME, { action: 'finish', id: next.item.id }, at(22));
  assert.deepEqual([done.freed, done.item.page, done.streak, done.finished_this_year], [true, 464, 3, 1]);
  assert.equal(status(db, 'b1'), 'available');
  assert.deepEqual((await listReading(db, ME, at(22))).reading, []);
});

test('the website and Dewey agree on what is being read', async () => {
  const db = fakeDb(SHELF());
  // Marked on the website, with no page yet; a book kept private isn't being read.
  db.tables.Book[0].status = 'personal';
  assert.deepEqual((await listReading(db, ME)).reading.map((b) => [b.book_id, b.page]), [['b1', null]]);
  await saveReading(db, ME, { action: 'update', book_id: 'b1', page: 10 });
  // "Done reading" on the website finishes it here, and lending it out stops it.
  db.tables.Book[0].status = 'available';
  assert.deepEqual((await listReading(db, ME)).reading, []);
  assert.equal(db.tables.Reading[0].status, 'finished');
  await saveReading(db, ME, { action: 'update', book_id: 'b1', page: 10 });
  db.tables.Book[0].status = 'checked_out';
  assert.deepEqual((await listReading(db, ME)).reading, []);
  assert.equal(db.tables.Reading[1].status, 'stopped');
});

test('a cover found later is filled in, here and on their own copy, but never replaced', async () => {
  const db = fakeDb(SHELF());
  await saveReading(db, ME, { action: 'update', book_id: 'b1', page: 10 });
  const save = (cover_image) => saveReading(db, ME, { action: 'update', book_id: 'b1', cover_image });
  await save('http://x/plain.jpg');
  assert.equal(db.tables.Book[0].cover_image, undefined);
  assert.equal((await save('https://x/a.jpg')).item.cover_image, 'https://x/a.jpg');
  assert.equal((await save('https://x/b.jpg')).item.cover_image, 'https://x/a.jpg');
  assert.equal(db.tables.Book[0].cover_image, 'https://x/a.jpg');
  const other = await saveReading(db, ME, { action: 'update', title: 'Odd', cover_image: 'https://x/c.jpg' });
  assert.equal(other.item.cover_image, 'https://x/c.jpg');
  await saveReading(db, ME, { action: 'update', book_id: 'b3', cover_image: 'https://x/d.jpg' });
  assert.equal(db.tables.Book[2].cover_image, undefined, "not on someone else's book");
});

test('private and other people\'s books keep their status', async () => {
  const db = fakeDb(SHELF());
  await saveReading(db, ME, { action: 'update', book_id: 'b2', page: 5 });
  assert.equal((await saveReading(db, ME, { action: 'finish', book_id: 'b2' })).freed, false);
  assert.equal(status(db, 'b2'), 'personal');
  assert.equal((await saveReading(db, ME, { action: 'update', book_id: 'b3', page: 70 })).item.percent, 10);
  assert.equal(status(db, 'b3'), 'checked_out');
  // Not theirs and not on loan to them: nothing about it is given away.
  assert.equal((await saveReading(db, ME, { action: 'update', book_id: 'b4', page: 1 })).status, 400);
  assert.equal((await saveReading(db, { ...ME, email: 'x@example.com' }, { action: 'stop', id: 'r1' })).status, 404);
});

test('page counts: another edition, halfway, and nonsense', async () => {
  const db = fakeDb(SHELF());
  assert.equal((await saveReading(db, ME, { action: 'update', book_id: 'b1', percent: 50 })).item.page, 232);
  const past = await saveReading(db, ME, { action: 'update', book_id: 'b1', page: 480 });
  assert.deepEqual([past.outgrown, past.item.pages, past.item.page], [464, null, 480]);
  assert.equal((await saveReading(db, ME, { action: 'update', book_id: 'b1', page: -3 })).item.page, 480);
  assert.equal((await saveReading(db, ME, { action: 'nope' })).status, 400);
});

test('days in a row, on the reader\'s own calendar', () => {
  const rows = [{ log: [{ day: '2026-12-20' }, { day: '2026-12-22' }] }, { log: [{ day: '2026-12-21' }] }];
  assert.equal(streakOf(rows, '2026-12-22'), 3);
  assert.equal(streakOf(rows, '2026-12-23'), 3);
  assert.equal(streakOf(rows, '2026-12-24'), 0);
  assert.equal(dayOf(ME, at(24, '23:30')), '2026-12-25');
  assert.equal(dayOf({ phone_number: '+12125550123' }, at(25, '02:00')), '2026-12-24');
});

function chat(books = SHELF(), lang = 'en', me = ME) {
  let nudge = null;
  let week = null;
  const db = fakeDb(books);
  let state = { lang };
  let next = {};
  let now = at(20);
  const deps = {
    loadState: async () => structuredClone(state),
    saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); },
    now: () => now,
    shelfUrl: () => 'https://shelf.is/s',
    classify: async () => ({ intent: 'other', topic: '', title: '', author: '', page: 0, pages: 0, percent: 0, ...next }),
    findBooks: async () => ({ mine: [], elsewhere: 0 }),
    myBooks: async () => db.tables.Book.filter((b) => b.owner_email === 'me@example.com'),
    borrowedBooks: async () => db.tables.Book.filter((b) => b.borrower_email === 'me@example.com'),
    reading: (u) => listReading(db, u, now),
    saveReading: async (u, ask) => { const r = await saveReading(db, u, ask, now); if (r.error) throw new Error(r.error); return r; },
    findEdition: async (_u, { title }) => (title === 'Dune' ? { title: 'Dune', author: 'Frank Herbert', pages: 600 } : null),
  };
  if (me.nudges) Object.assign(deps, { nudge: async () => nudge, setNudge: async (_u, n) => { if (me.stopped) return 'stopped'; nudge = n; return 'ok'; }, week: async () => week, setWeek: async (_u, w) => { if (me.stopped) return 'stopped'; week = w; return 'ok'; } });
  let seen = [];
  deps.identify = async () => ({ books: seen, unreadable_count: 0 });
  deps.lookupIsbn = async (isbns) => isbns.map(() => ({ found: false }));
  deps.lookup = async (qs) => qs.map((q) => (q.title === 'Dune' ? { found: true, title: 'Dune', author: 'Frank Herbert', pages: 600, isbn13: '9780441013593' } : { found: false }));
  deps.addBooks = async (_u, added) => { added.forEach((b) => db.tables.Book.push({ id: 'new', status: 'available', owner_email: 'me@example.com', ...b })); return { added, failed: [] }; };
  deps.existingBooks = deps.myBooks;
  const photo = (books) => { seen = books.map((title) => ({ title, author: '', confidence: 'high' })); return { images: [{ data: 'x' }] }; };
  const say = async (text, meaning = {}, more = {}) => { next = meaning; const { replies } = await handleMessage({ user: me, text, ...more }, deps); assert.equal(replies.length, 1); return replies[0]; };
  return { say, photo, db, start: (ask = 'start') => { state.reading = { ask }; }, state: () => state, nudge: () => nudge, week: () => week, on: (d, time) => { now = at(d, time); } };
}

test('a book from your shelf, day by day', async () => {
  const c = chat();
  assert.equal(await c.say("I'm on page 116 of Sapiens", { intent: 'reading', title: 'Sapiens', page: 116 }),
    "📖 Sapiens: page 116 of 464 (25%)\nIt's marked as reading on your shelf, so nobody asks for it.\nNow read for 5 minutes and tell me what page you get to.");
  c.on(21);
  assert.equal(await c.say('135'), 'Nice job! 19 more pages 🎉\n📖 Sapiens: page 135 of 464 (29%)\n🔥 2 days in a row. Enjoy it, in your inside voice 🤫📖');
  assert.equal(await c.say('what page am I on?', { intent: 'my_reading' }), '📖 Sapiens: page 135 of 464 (29%)\n329 pages to go.\n🔥 2 days in a row.');
  assert.match(await c.say('page 464'), /\nDid you finish it\?$/);
  assert.equal(await c.say('yes'), '🎉 You finished Sapiens!\nPeople can borrow it from your shelf again.');
});

test('books that are not on your shelf', async () => {
  const c = chat();
  assert.equal(await c.say('what am I reading?', { intent: 'my_reading' }), "You haven't told me what you're reading yet. What's the title?");
  assert.equal(await c.say('Dune'), "📖 You're reading Dune. What page are you on?");
  assert.equal(await c.say('150'), '📖 Dune: page 150 of 600 (25%)\nNow read for 5 minutes and tell me what page you get to.');
  assert.equal(await c.say("I'm on page 20 of Odd Little Book", { intent: 'reading', title: 'Odd Little Book', page: 20 }), '📖 Odd Little Book: page 20\nHow many pages does it have?');
  assert.equal(await c.say('200'), '📖 Odd Little Book: page 20 of 200 (10%)\nThat\'s great, keep reading 🐛📚');
  assert.equal(await c.say('what am I reading?', { intent: 'my_reading' }), "📖 You're reading:\n• Dune: page 150 of 600 (25%)\n• Odd Little Book: page 20 of 200 (10%)");
  assert.equal(await c.say('page 30'), 'Which one?\n1. Dune\n2. Odd Little Book\nReply with a number.');
  assert.match(await c.say('2'), /^Nice job! 10 more pages 🎉\n📖 Odd Little Book: page 30 of 200/);
  assert.equal(await c.say('I gave up on Dune', { intent: 'stop_reading', title: 'Dune' }), 'OK, I stopped keeping track of Dune.');
});

test('numbers and "finished" mean something else when nobody is reading', async () => {
  const c = chat();
  assert.match(await c.say('finished'), /^Sorry, I didn't follow/);
  assert.match(await c.say('135'), /^Sorry, I didn't follow/);
  assert.equal(readReading('135', null), null);
  assert.deepEqual(readReading("I'm on page 12", null), { kind: 'reading', page: 12 });
  assert.equal(readReading('page 12 of Dune', null), null);
});

test('starting with a photo of the book', async () => {
  const c = chat([]);
  assert.match(await c.say('Hi'), /What book are you reading\? Text me the title or a photo\.$/);
  assert.equal(await c.say('', {}, c.photo(['Dune'])), "📖 You're reading Dune. What page are you on?");
  assert.equal(await c.say('150'), '📖 Dune: page 150 of 600 (25%)\nIs it your own copy? I can put it on your shelf.');
  assert.equal(await c.say('yes'), "✓ Added Dune.\nIt's marked as reading on your shelf, so nobody asks for it.\nNow read for 5 minutes and tell me what page you get to.");
  assert.deepEqual([c.db.tables.Reading[0].book_id, status(c.db, 'new')], ['new', 'personal']);
  assert.match(await c.say('160'), /page 160 of 600/);
});

test('the photo with its page, a wrong guess, and shelf photos', async () => {
  const c = chat([]);
  assert.match(await c.say('page 60', {}, c.photo(['Dune'])), /^📖 Dune: page 60 of 600 \(10%\)\nIs it your own copy/);
  assert.equal(await c.say('no'), 'Now read for 5 minutes and tell me what page you get to.');
  c.start();
  assert.match(await c.say('', {}, c.photo(['Odd Book'])), /^📖 You're reading Odd Book/);
  assert.equal(await c.say('no'), 'Which book? Tell me its title.');
  assert.match(await c.say('', {}, c.photo([])), /^Which book/);
  assert.equal(c.db.tables.Reading[1].status, 'stopped');
  // Without the question or a caption, a photo is still for the shelf.
  await c.say('nothing');
  assert.match(await c.say('', {}, c.photo(['Dune'])), /^✓ Added Dune\./);
});

test('"hi" from someone Dewey knows: their name and their book, not who he is again', async () => {
  const c = chat([], 'en', { ...ME, full_name: 'Dana Levi' });
  assert.match(await c.say('hi'), /^Hi, I'm Dewey/);
  assert.equal(await c.say('hi'), 'Hi Dana! 🤓 What book are you reading? Text me the title or a photo.');
  assert.match(await c.say('Dune'), /What page are you on\?$/);
  assert.equal(await c.say('hey dewey'), "Hi Dana! 🤓 What can I help you with? Or tell me what page of Dune you're on.");
  await c.say('40');
  assert.equal(await c.say('hi'), "Hi Dana! 🤓 What can I help you with? Or tell me what page of Dune you're on.");
  assert.equal(await c.say('good'), '👍');
  assert.match(await c.say('60'), /Dune: page 60 of 600/);
  for (const full_name of ['', null, '+972541234567', 'wa-1@phone.shelf.is', '🌸']) assert.equal(firstName({ full_name }), '');
});

test('hello after hours away: how he can help, not what they last talked about', async () => {
  const c = chat([], 'en', { ...ME, full_name: 'Dana Levi' });
  const later = (h) => { const s = c.state(); s.updated_at = new Date(Date.parse(s.updated_at) - h * 3600000).toISOString(); };
  await c.say('hi');
  later(5);
  assert.equal(await c.say('Good morning'), "Hi Dana! 🤓 How can I help? Borrow a book, share one, or tell me what you're reading.");
  await c.say("I'm reading Dune", { intent: 'reading', title: 'Dune' });
  later(5);
  assert.equal(await c.say('Good evening Dewey!'), "Hi Dana! 🤓 How can I help? Borrow a book, share one, or tell me what page you're on.");
  assert.match(await c.say('60'), /Dune: page 60 of 600/);
  later(0.1);
  assert.match(await c.say('hi'), /what page of Dune/);
  later(3);
  await c.say('hi');
  assert.match((await c.say('share one')).text, /^Send me a photo of your books/);
});

test('answering the opening question in words', async () => {
  const c = chat([]);
  c.start();
  assert.match(await c.say('Dune'), /^📖 You're reading Dune/);
  c.start();
  assert.match(await c.say('Dune, page 60', { intent: 'reading', title: 'Dune', page: 60 }), /^📖 Dune: page 60/);
  c.start();
  assert.match(await c.say('nothing'), /^No problem! Reply "find"/);
});

const SAID = {
  he: ['עמוד 150', 'סיימתי'], ar: ['صفحة 150', 'أنهيته'], es: ['Voy por la página 150', 'Lo terminé'], fr: ['page 150', "Je l'ai fini"],
  de: ['Seite 150', 'fertig'], hi: ['पेज 150', 'पूरी पढ़ ली'], pt: ['página 150', 'terminei'], zh: ['第 150 页', '读完了'],
};
for (const [lang, [page, finished]] of Object.entries(SAID)) {
  test(`reading in ${lang}`, async () => {
    const english = (s) => toEnglish(s, lang)?.text ?? s;
    assert.deepEqual(readReading(english(page), null), { kind: 'reading', page: 150 });
    assert.deepEqual(readReading(english(finished), null), { kind: 'finished' });
    const c = chat([{ id: 'b1', title: 'Dune', status: 'personal', pages: 600 }], lang);
    const R = REPLIES[lang];
    assert.equal(await c.say(page), `📖 ${R['{title}: page {page} of {pages} ({percent}%)'].replace('{title}', 'Dune').replace('{page}', 150).replace('{pages}', 600).replace('{percent}', 25)}\n${R['Happy reading 🐛📚']}`);
    assert.ok((await c.say(finished)).startsWith(R['🎉 You finished {title}!'].replace('{title}', 'Dune')));
  });
}
test('"page 150" in an English chat stays English', () => assert.equal(toEnglish('page 150', 'en'), null));

test('cheers people on, in different words, only when they read further', async () => {
  const c = chat();
  await c.say('page 142');
  assert.doesNotMatch(await c.say('Sapiens'), /more page/);
  assert.match(await c.say('Now page 149'), /^Nice job! 7 more pages 🎉\n📖 Sapiens: page 149 of 464/);
  assert.match(await c.say('150'), /^Way to go! 1 more page 👏\n/);
  assert.match(await c.say('page 150'), /^📖/);
  assert.match(await c.say('page 120'), /^📖/);
  assert.match(await c.say('page 130'), /^Look at you go! 10 more pages 💪/);
  const he = chat(SHELF(), 'he');
  await he.say('עמוד 10');
  await he.say('Sapiens');
  assert.match(await he.say('עמוד 12'), /^כל הכבוד! עוד 2 עמודים 🎉\n/);
});

const STOPPED = 'OK, I won\'t ask about your reading any more. If you change your mind, text "check in with me".';
const OFF = { off: true };

test('a daily check-in never starts by itself, and is easy to turn on and off', async () => {
  const c = chat(SHELF(), 'en', { ...ME, nudges: true });
  await c.say('page 100');
  const first = await c.say('Sapiens');
  assert.doesNotMatch(first, /check in/);
  assert.equal(c.nudge(), null);
  assert.match(await c.say('check in with me'), /^✓ I'll check in every day at 8:00 PM, /);
  assert.deepEqual(c.nudge(), { at: 1200, zone: 'Asia/Jerusalem', daily: true });
  // A bare number is a page, not a time.
  assert.match(await c.say('120'), /page 120 of 464/);
  assert.equal(c.nudge().at, 1200);

  const asked = () => { c.start('page'); Object.assign(c.state().reading, { id: c.db.tables.Reading[0].id, challenge: true, checkin: true }); };
  asked();
  assert.match(await c.say('yes!'), /^Nice! What page did you get to/);
  asked();
  assert.match(await c.say("No, I didn't get to it"), /^No problem! There's always tomorrow/);
  asked();
  assert.match(await c.say('nope, was a crazy day', { intent: 'no_reading' }), /^No problem! There's always tomorrow/);
  asked();
  assert.match(await c.say('not today, ask me tomorrow'), /^No problem! There's always tomorrow/);
  assert.equal(c.nudge().daily, true);
  for (const no of ['No', 'no, thank you', 'No thanks!', 'לא תודה', "please don't ask me this again", 'nah, not interested', 'turn this off', 'stop asking me', 'תפסיק לשאול אותי']) {
    asked();
    await c.say(no);
    assert.deepEqual(c.nudge(), OFF, no);
    assert.match(await c.say('check in with me'), /^✓ I'll check in every day/);
  }
  assert.equal(await c.say('stop checking in'), STOPPED);
  // It never starts again by itself.
  await c.say('page 130');
  assert.deepEqual(c.nudge(), OFF);
});

test('reading for 5 minutes, then a reminder now and then', async () => {
  const c = chat(SHELF(), 'en', { ...ME, nudges: true });
  await c.say('page 100', {});
  await c.say('Sapiens');
  assert.equal(await c.say('read 5 minutes'), '⏱️ Read Sapiens for 5 minutes, then tell me what page you get to.');
  assert.equal(await c.say('ok'), '👍');
  // "Done" is the 5 minutes, not the book.
  assert.match(await c.say('done'), /^Nice! What page did you get to\?/);
  assert.match(await c.say('104'), /^Nice job! 4 more pages 🎉\n📖 Sapiens: page 104 of 464 \(22%\)/);
  await c.say('stop reminders');
  assert.match(await c.say('remind me to read', { intent: 'nudge', time: '' }), /^What time should I/);
  assert.match(await c.say('8:30 pm'), /^✓ If a few days go by without reading, I'll nudge you at 8:30 PM\./);
  assert.deepEqual(c.nudge(), { at: 20 * 60 + 30, zone: 'Asia/Jerusalem', last: dayOf(ME) });
  assert.equal(await c.say('stop reminders'), STOPPED);
  assert.deepEqual(c.nudge(), OFF);
  await c.say('remind me to read', { intent: 'nudge', time: '' });
  assert.match(await c.say('7'), /at 7:00 PM/);
  await c.say('stop reminders');
  // Every day only when they say so.
  assert.match(await c.say('remind me every day at 8 in the morning', { intent: 'nudge', time: '08:00', daily: true }), /^✓ I'll check in every day at 8:00 AM/);
  assert.deepEqual(c.nudge(), { at: 480, zone: 'Asia/Jerusalem', daily: true });
  // Changing the time keeps it daily.
  assert.match(await c.say('9 pm'), /^✓ I'll check in every day at 9:00 PM/);
  assert.match(await c.say('make it 7', { intent: 'nudge', time: '19:00' }), /^✓ I'll check in every day at 7:00 PM/);
});

test('"done" twice is the whole book, and the page still counts after thanks', async () => {
  const c = chat();
  await c.say('page 100');
  await c.say('Sapiens');
  await c.say('thanks!');
  assert.match(await c.say('101'), /page 101/);
  await c.say('read 5 minutes');
  await c.say('done');
  assert.match(await c.say('finished'), /^🎉 You finished Sapiens!/);
});

test('a reminder where the time zone is not known, or alerts are off', async () => {
  const c = chat([], 'en', { ...ME, phone_number: '+13105550123', nudges: true });
  assert.equal(await c.say('remind me to read at 9 pm', { intent: 'nudge', time: '21:00' }), 'What time is it where you are now?');
  const la = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }).format(new Date());
  assert.match(await c.say(la), /at 9:00 PM\. .*\nWhat book are you reading\?/s);
  assert.equal(c.nudge().at, 21 * 60);
  assert.equal(readTime(la) != null && zoneAt(readTime(la), { phone_number: '+13105550123' }, new Date()), c.nudge().zone);
  assert.match(await chat(SHELF(), 'en', { ...ME, nudges: true, stopped: true }).say('remind me at 9', { intent: 'nudge', time: '21:00' }), /Text START/);
});

test('times, as people write them', () => {
  for (const [t, at] of [['8', 1200], ['8 pm', 1200], ['8am', 480], ['08:00', 480], ['20:00', 1200], ['7.30 p.m.', 1170], ['at 9 in the morning', 540], ['12', 720], ['12 am', 0], ['ב-8 בערב', 1200], ['20h', 1200], ['20 Uhr', 1200], ['8 de la mañana', 480], ['晚上8点', 1200], ['page 135', null], ['135', null], ['25:00', null], ['hello', null]]) assert.equal(readTime(t), at, t);
  assert.equal(sureZone({ phone_number: '+4915112345678' }), 'Europe/Berlin');
  assert.equal(sureZone({ phone_number: '+12125550123' }), null);
  assert.equal(zoneAt(readTime('2:10', null), { phone_number: '+12125550123' }, at(25, '22:10')), 'America/Los_Angeles');
});

test('when a reminder is due', () => {
  const n = { at: 1200, zone: 'Asia/Jerusalem', last: '2026-12-17' };
  assert.equal(nudgeDay(n, null, at(20, '17:59')), null);
  assert.equal(nudgeDay(n, null, at(20, '18:01')), '2026-12-20');
  assert.equal(nudgeDay(n, null, at(19, '18:01')), null); // too soon
  assert.equal(nudgeDay(n, '2026-12-18', at(20, '18:01')), null); // they're reading
  assert.equal(nudgeDay(n, '2026-12-17', at(20, '18:01')), '2026-12-20');
  assert.equal(nudgeDay({ ...n, missed: 2 }, '2026-12-16', at(20, '18:01')), null); // paused
  assert.equal(nudgeDay({ ...n, missed: 2 }, '2026-12-17', at(20, '18:01')), '2026-12-20'); // back
  const daily = { at: 1410, zone: 'Asia/Jerusalem', daily: true };
  assert.equal(nudgeDay(daily, '2026-12-20', at(20, '21:31')), null); // read already
  assert.equal(nudgeDay(daily, '2026-12-19', at(20, '21:31')), '2026-12-20');
  assert.equal(nudgeDay({ ...daily, last: '2026-12-20' }, null, at(20, '22:01')), null); // past midnight, same reminder
  for (const t of ['every day at 8', 'כל יום ב-20:00', 'jeden Tag um 20 Uhr', '每天晚上8点']) assert.ok(saysDaily(t), t);
  assert.ok(!saysDaily('8 pm'));
});

const STOPS = { he: 'להפסיק תזכורות', ar: 'أوقف التذكيرات', es: 'parar recordatorios', fr: 'arrêter les rappels', de: 'Erinnerungen stoppen', hi: 'रिमाइंडर बंद करें', pt: 'parar lembretes', zh: '停止阅读提醒' };
const NO_THANKS = { he: ['לא, תודה', 'תשאל אותי כל יום'], ar: ['لا شكرا', 'اسألني كل يوم'], es: ['no, gracias', 'pregúntame cada día'], fr: ['non merci', 'demande-moi chaque jour'], de: ['nein danke', 'frag mich jeden Tag'], hi: ['नहीं, धन्यवाद', 'मुझसे हर दिन पूछो'], pt: ['não, obrigado', 'me pergunte todos os dias'], zh: ['不用了，谢谢', '每天问我'] };
for (const [lang, [no, again]] of Object.entries(NO_THANKS)) {
  test(`turning the check-in on and off in ${lang}`, async () => {
    const c = chat(SHELF(), lang, { ...ME, nudges: true });
    await c.say(again);
    assert.equal(c.nudge()?.daily, true);
    c.start('page');
    c.state().reading.checkin = true;
    assert.equal(await c.say(no), REPLIES[lang][STOPPED]);
    assert.deepEqual(c.nudge(), OFF);
  });
}
for (const [lang, words] of Object.entries(STOPS)) {
  test(`stopping the reminder in ${lang}`, async () => {
    const c = chat(SHELF(), lang, { ...ME, nudges: true });
    assert.equal(await c.say(words), REPLIES[lang][STOPPED]);
    assert.equal(alertCommand(words), null);
  });
}

test('sends them off warmly, and says good night only late in their own evening', async () => {
  const c = chat();
  await c.say('page 100');
  await c.say('Sapiens');
  assert.equal(await c.say('103'), 'Nice job! 3 more pages 🎉\n📖 Sapiens: page 103 of 464 (22%)\nEnjoy it, in your inside voice 🤫📖');
  assert.equal(await c.say('page 103'), '📖 Sapiens: page 103 of 464 (22%)\nEnjoy it, in your inside voice 🤫📖');
  c.on(21, '20:30'); // 22:30 in Israel
  assert.equal(await c.say('106'), 'Way to go! 3 more pages 👏\n📖 Sapiens: page 106 of 464 (23%)\n🔥 2 days in a row. Good night, see you tomorrow 🌙📚');
  const us = chat(SHELF(), 'en', { ...ME, phone_number: '+13105550123' });
  us.on(21, '05:00');
  await us.say('page 100');
  await us.say('Sapiens');
  assert.doesNotMatch(await us.say('103'), /tomorrow/);
});

test('how much they read in the last 7 days, beside the 7 before', async () => {
  const c = chat(SHELF(), 'en', { ...ME, nudges: true });
  const ask = () => c.say('can you give me a weekly progress of how much i read?', { intent: 'my_week' });
  assert.match(await ask(), /^You haven't told me what you're reading yet/);
  c.on(10);
  await c.say('page 100 of Sapiens', { intent: 'reading', title: 'Sapiens', page: 100 });
  assert.equal(await ask(), "📊 Your last 7 days: 0 pages · 1 day · 1 book\nI count from the first page you tell me, so keep them coming.\nWant this every Sunday? Just say yes.");
  assert.match(await c.say('yes'), /^✓ Every Sunday at 6:00 PM/);
  assert.deepEqual(c.week(), { zone: 'Asia/Jerusalem' });
  c.on(11);
  await c.say('page 120');
  await c.say('page 130'); // the same day counts from where it began
  c.on(17);
  await c.say('page 150');
  c.on(18);
  await c.say('page 175');
  // The 12th to the 18th, then the 5th to the 11th. Offered only once.
  assert.equal(await ask(), "📊 Your last 7 days: 45 pages · 2 days · 1 book\nThat's 15 pages more than the week before! 👏\n🔥 2 days in a row.");
  c.on(24);
  assert.equal(await ask(), '📊 Your last 7 days: 25 pages · 1 day · 1 book\nThe week before: 50 pages.');
  c.on(30);
  assert.match(await ask(), /^📊 No reading in the last 7 days\./);
  assert.equal(await c.say('stop weekly summary'), 'OK, no more weekly summary. Ask me any time how much you read.');
  assert.equal(c.week(), null);
});

test('the weekly summary is stopped in every language, and never sent to someone who texted STOP', async () => {
  for (const [lang, dictionary] of Object.entries(REPLIES)) {
    const words = Object.entries(dictionary).find(([en]) => en.startsWith('✓ Every Sunday at'))[1].match(/["„«“]\s?([^"”“»]+?)\s?["”“»]/)[1];
    assert.equal(readReading(lang === 'he' ? words : toEnglish(words, lang)?.text, null)?.kind, 'week_off', `${lang}: ${words}`);
    assert.equal(alertCommand(words), null, `${lang}: ${words}`);
  }
  const c = chat(SHELF(), 'en', { ...ME, nudges: true, stopped: true });
  assert.match(await c.say('send me that every week', { intent: 'week_on' }), /Text START/);
  assert.equal(c.week(), null);
});

test('it is due for an hour on Sunday evening where they are', () => {
  const due = (time) => weekDay('Asia/Jerusalem', new Date(time));
  assert.equal(due('2026-12-20T16:00:00Z'), '2026-12-20');
  assert.equal(due('2026-12-20T16:59:00Z'), '2026-12-20');
  for (const t of ['2026-12-20T15:59:00Z', '2026-12-20T17:00:00Z', '2026-12-21T16:00:00Z']) assert.equal(due(t), null, t);
  assert.equal(weekDay('America/Los_Angeles', new Date('2026-12-21T02:10:00Z')), '2026-12-20');
});

test('a friendly no to the weekly summary is a no', async () => {
  const c = chat(SHELF(), 'en', { ...ME, nudges: true });
  c.on(10);
  await c.say('page 100 of Sapiens', { intent: 'reading', title: 'Sapiens', page: 100 });
  assert.match(await c.say('how much did i read this week?', { intent: 'my_week' }), /Just say yes\.$/);
  assert.equal(await c.say("Nah I\u2019m good", { intent: 'thanks' }), "OK, I'll leave it as it is.");
  assert.ok(!c.week());
});
