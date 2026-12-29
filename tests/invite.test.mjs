// Joining, browsing and inviting through Dewey: the chat side (server/agent/invite.js) and
// the rules behind the links (functions/shared/invites.ts), on an in-memory database.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // the Deno.env shim the ported code reads
const { newCode, readJoinCode, groupInvite, friendMessage, groupMessage, joinText, joinPage } = await import('../server/shared/invites.js');
const { openBookPage, pickBooks, starOnPage } = await import('../server/shared/bookPage.js');
const { render } = await import('../api/join/[code].js');
const { translator } = await import('../server/shared/emailText.js');
const { publicEmail } = await import('../server/shared/groups.js');
const { inviteDeps } = await import('../server/agent/inviteDeps.js');
const { readCommand } = await import('../server/agent/invite.js');
const { handleMessage } = await import('../server/agent/conversation.js');

function table(rows = []) {
  let n = 0;
  const matches = (r, q) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : r[k] === v));
  return {
    rows,
    filter: async (q) => rows.filter((r) => matches(r, q)),
    list: async () => [...rows],
    get: async (id) => rows.find((r) => r.id === id),
    create: async (d) => { const r = { id: `new${++n}`, ...d }; rows.push(r); return r; },
    update: async (id, d) => Object.assign(rows.find((r) => r.id === id), d),
    delete: async (id) => { rows.splice(rows.findIndex((r) => r.id === id), 1); },
  };
}

function world() {
  const book = (id, title, owner, status = 'available') => ({ id, title, status, owner_email: `${owner}@x.com`, owner_name: owner, created_date: id });
  const db = {
    User: table([
      { id: 'sam', email: 'sam@x.com', full_name: 'Sam', dewey_code: 'SAMSAM22' },
      { id: 'ari', email: 'ari@x.com', full_name: 'Ari' },
      { id: 'dana', email: '972541234567@phone.shelf.is', full_name: 'Dana Levi', isNew: true },
    ]),
    Book: table([
      ...[1, 2, 3, 4, 5, 6].map((n) => book(`s${n}`, `Sam ${n}`, 'sam')),
      book('s7', 'Lent', 'sam', 'checked_out'), book('s8', 'Private', 'sam', 'personal'),
      book('a1', 'Ari 1', 'ari'),
    ]),
    LendingGroup: table([{ id: 'g', name: 'Tuesday Club', owner_email: 'sam@x.com', join_link_active: true, dewey_code: 'GRPGRP33' }]),
    GroupMembership: table([
      { id: 'm1', group_id: 'g', group_name: 'Tuesday Club', user_email: 'sam@x.com', role: 'admin', status: 'active' },
      { id: 'm2', group_id: 'g', group_name: 'Tuesday Club', user_email: 'ari@x.com', role: 'member', status: 'active' },
    ]),
    Connection: table(), Library: table(), BookWish: table(), Notification: table(), NotificationQueue: table(),
  };
  const states = {};
  const asked = [];
  const deps = {
    ...inviteDeps(db),
    startGroup: async (user, name) => {
      const group = await db.LendingGroup.create({ name, owner_email: user.email, join_link_active: true });
      await db.GroupMembership.create({ group_id: group.id, group_name: name, user_email: user.email, role: 'admin', status: 'active' });
      return { name, ...(await groupInvite(db, group, user.lang)) };
    },
    requestBorrow: async (_u, o) => { asked.push(o.book_id); },
    loadState: async (u) => states[u.id], saveState: async (u, s) => { states[u.id] = s; },
    shelfUrl: () => 'https://shelf.is/x',
  };
  const user = (id) => db.User.rows.find((u) => u.id === id);
  const say = async (id, text, extra = {}) => (await handleMessage({ user: user(id), text, ...extra }, deps)).replies;
  return { db, deps, say, asked, states };
}

test('codes: unambiguous, and ordinary sentences are not codes', () => {
  for (let i = 0; i < 200; i++) {
    const code = newCode();
    assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
    assert.equal(readJoinCode(`Join ${code}`), code);
  }
  assert.equal(readJoinCode('hi dewey, join k7qp2mx4'), 'K7QP2MX4');
  for (const locale of ['en', 'he']) {
    for (const who of [{}, { from: 'Sam' }, { from: 'שמעון' }, { group: 'Tuesday Club 📚' }]) {
      const text = joinText('K7QP2MX4', locale, who);
      assert.equal(readJoinCode(text), 'K7QP2MX4', text);
      assert.doesNotMatch(text, /[\u{10000}-\u{10FFFF}]/u);
    }
  }
  assert.equal(joinText('K7QP2MX4', 'en', { from: 'Sam' }), 'Hi Dewey! Sam invited me to Shelf. My invite code is K7QP2MX4');
  for (const t of ['K7QP2MX4', "Hey it's Dana, Sam sent me. K7QP2MX4 thanks!", 'code: k7qp2mx4', 'הקוד שלי הוא K7QP2MX4']) assert.equal(readJoinCode(t), 'K7QP2MX4', t);
  for (const t of ['Connect my Shelf account: SHELF-K7QP2MX4', '9780306406157', 'my code is broken', 'who has CATCH-22']) assert.equal(readJoinCode(t), null, t);
  assert.equal(readJoinCode('join everyone'), null);
  assert.equal(readJoinCode('join together please'), null);
});

test('commands', () => {
  const c = (t, s) => readCommand(t, s);
  assert.deepEqual(c('Start a group for Tuesday Book Club'), { type: 'start_group', name: 'Tuesday Book Club' });
  assert.deepEqual(c('create a new book club called "Page Turners"'), { type: 'start_group', name: 'Page Turners' });
  assert.deepEqual(c('start a group'), { type: 'start_group', name: '' });
  assert.deepEqual(c('invite to Tuesday Club'), { type: 'invite_group', name: 'Tuesday Club' });
  assert.deepEqual(c('invite my friends'), { type: 'invite' });
  assert.deepEqual(c('what books are available?'), { type: 'books' });
  assert.deepEqual(c('להסיר את דנה'), { type: 'remove', name: 'דנה' });
  for (const t of ['yes', 'skip 2', 'remove 2', '2 The Overstory', 'more', 'undo', 'who has Dune', 'link', 'open shelf']) assert.equal(c(t, {}), null, t);
});

test('a friend link connects a new person and links to every book', async () => {
  const { db, say, deps } = world();
  deps.findBooks = async (_u, { title }) => ({ mine: [{ book_id: 's5', title, owner: 'Sam', source: 'friend', status: 'available' }], elsewhere: 0 });
  const r = await say('dana', joinText('SAMSAM22', 'en', { from: 'Sam' }), { isNew: true });
  assert.match(r[0], /^Hi Dana, I'm Dewey/);
  assert.match(r[0], /You and Sam are now connected[^\n]*\n\n▶️ Here's how it works\. Watch our 1-minute video: https:\/\/shelf\.is\/watch\/en\n\n📚/);
  assert.match(r[0], /all 6 books you can borrow from Sam: https:\/\/shelf\.is\/s\/\w{12}\n/);
  assert.doesNotMatch(r[0], /1\. |more/);
  assert.equal(r.length, 1);
  assert.match(r[0], /Tap one to ask for it\. The link is just for you\.\n\nGot books you'd lend\? Send me one photo of a few of them\.$/);
  assert.equal(db.Connection.rows.length, 1);
  assert.equal(db.Notification.rows[0].recipient_email, 'sam@x.com');
  assert.match((await say('dana', 'Sam 5'))[0], /Sam has Sam 5\. Want me to ask/); // a bare title
  const yes = await say('dana', 'yes');
  assert.match(yes[0].text, /^✓ Asked Sam for Sam 5/);

  assert.match((await say('dana', 'join samsam22'))[0], /already connected/); // links sent earlier
  assert.doesNotMatch((await say('dana', 'how does this work?'))[0], /Want me to ask/);
  assert.equal(db.Connection.rows.length, 1);
  assert.match((await say('dana', 'undo'))[0], /no longer connected/);
  assert.equal(db.Connection.rows.length, 0);
});

// Dewey as he really is: asked where they are, people say it in words.
function asking({ sam = true } = {}) {
  const w = world();
  if (sam) w.db.Library.rows.push({ id: 'sam', owner_email: 'sam@x.com', address: 'Jerusalem', lat: 31.77, lng: 35.21 });
  const TOWNS = { 'Tel Aviv': [32.08, 34.78], Brooklyn: [40.68, -73.94] };
  w.deps.setArea = async (user, { place }) => {
    if (!TOWNS[place]) return { error: 'not_found' };
    w.db.Library.rows.push({ id: 'mine', owner_email: user.email, address: place, lat: TOWNS[place][0], lng: TOWNS[place][1] });
    return { area: place };
  };
  w.friends = () => w.db.Connection.rows.length;
  w.told = () => w.db.Notification.rows.map((n) => n.type);
  return w;
}

test('a friend link asks where they are first, and connects people near each other', async () => {
  const { say, friends, told } = asking();
  const hi = await say('dana', joinText('SAMSAM22', 'en', { from: 'Sam' }), { isNew: true });
  assert.deepEqual(hi, ["Hi Dana, I'm Dewey 🤓, your Shelf librarian. Shelf is for borrowing books from people near you.\n\nWhat neighborhood or town are you in? Just the area, no street needed."]);
  assert.equal(friends(), 0);
  const [r] = await say('dana', 'Tel Aviv');
  assert.match(r, /^✓ Got it, Tel Aviv\. Your friends can see that\.\n\nYou and Sam are now connected[^]*\/watch\/en\n[^]*all 6 books you can borrow from Sam/);
  assert.deepEqual([friends(), told()], [1, ['friend_joined']]);
  assert.match((await say('dana', 'undo'))[0], /no longer connected/);
});

test('someone too far away joins Shelf but is not connected, and their friend hears it once', async () => {
  const { db, say, friends, told } = asking();
  await say('dana', 'Join SAMSAM22', { isNew: true });
  const [r] = await say('dana', 'Brooklyn');
  assert.match(r.text, /Sam is too far away to swap books with, so I haven't connected you two\./);
  assert.match(r.image, /photo-ways/); // he asks for a photo of their books, so it shows how
  assert.doesNotMatch(r.text, /Jerusalem/);
  await say('dana', 'Join SAMSAM22');
  assert.deepEqual([friends(), told()], [0, ['friend_too_far']]);
  assert.doesNotMatch(db.Notification.rows[0].message, /Brooklyn/);
});

test('whoever does not say where they are is connected as before', async () => {
  for (const words of [['no'], ['who has Sam 5?'], ['Nowhere', 'Nowhere'], ['books']]) {
    const w = asking();
    w.deps.findBooks = async (_u, { title }) => ({ mine: w.friends() ? [{ book_id: 's5', title, owner: 'Sam', source: 'friend', status: 'available' }] : [], elsewhere: 0 });
    await w.say('dana', 'Join SAMSAM22', { isNew: true });
    let last;
    for (const t of words) last = (await w.say('dana', t))[0];
    assert.equal(w.friends(), 1, words[0]);
    assert.match(last, /You and Sam are now connected/, words[0]);
    if (words[0].startsWith('who')) assert.match(last, /^📚 Sam has Sam 5/);
  }
  const unknown = asking({ sam: false }); // Sam hasn't said either
  await unknown.say('dana', 'Join SAMSAM22', { isNew: true });
  assert.match((await unknown.say('dana', 'Brooklyn'))[0], /now connected/);
});

test('a friend with no books yet: no link', async () => {
  const { db, say } = world();
  db.Book.rows.length = 0;
  const r = await say('dana', 'Join SAMSAM22', { isNew: true });
  assert.match(r[0], /Sam hasn't added any books yet[^]*\n\nGot books you'd lend\?/);
  assert.doesNotMatch(r[0], /\/s\//);
});

test('"books" lists a few in the chat, takes several requests, and links to the rest', async () => {
  const { say, asked } = world();
  await say('dana', 'Join SAMSAM22');
  const [list] = await say('dana', 'books');
  assert.match(list, /6 books you can borrow:\n1\. Sam 6 /);
  assert.match(list, /"more" for 1 more[^]*see all 6 with their covers: https:/);
  assert.match((await say('dana', 'more'))[0], /^6\. Sam 1/);
  assert.match((await say('dana', '6'))[0].text, /Asked Sam for Sam 1/);
  assert.match((await say('dana', '2'))[0], /Asked Sam for Sam 5/);
  assert.deepEqual(asked, ['s1', 's5']);
});

test('the page of books opens on one device, only while they are connected, and for a week', async () => {
  const { db, say } = world();
  const link = async (text) => (await say('dana', text))[0].match(/\/s\/(\w{12})/)[1];
  const mine = 'a'.repeat(36), other = 'b'.repeat(36);
  const id = await link('Join SAMSAM22');
  const page = await openBookPage(db, { id, device: mine });
  assert.equal(page.status, 'ok');
  assert.equal(page.name, 'Sam');
  assert.equal(page.books.length, 6);
  assert.deepEqual(Object.keys(page.books[0]), ['id', 'title', 'author', 'owner', 'cover', 'subjects', 'starred']);
  assert.doesNotMatch(JSON.stringify(page), /@|Lent|Private/);

  assert.deepEqual(await openBookPage(db, { id, device: other }), { status: 'other_device' });
  assert.equal((await openBookPage(db, { id, device: mine })).status, 'ok');
  assert.equal((await openBookPage(db, { id: `${id.slice(0, 6)}aaaaaa`, device: other })).status, 'expired');
  assert.equal((await openBookPage(db, { id, device: mine }, Date.now() + 8 * 24 * 3600 * 1000)).status, 'expired');

  const group = await link('Join GRPGRP33');
  assert.equal((await openBookPage(db, { id: group, device: mine })).name, 'Tuesday Club');
  assert.equal((await openBookPage(db, { id, device: mine })).status, 'ok'); // the first link still works

  await say('dana', 'remove sam');
  assert.deepEqual(await openBookPage(db, { id, device: mine }), { status: 'gone' });
  await say('dana', 'leave tuesday club');
  assert.deepEqual(await openBookPage(db, { id: group, device: mine }), { status: 'gone' });
});

test('the page of books: three to start with are chosen once, and a star stays private to this device', async () => {
  const { db, say } = world();
  const id = (await say('dana', 'Join GRPGRP33'))[0].match(/\/s\/(\w{12})/)[1];
  const [mine, other] = ['a'.repeat(36), 'b'.repeat(36)];
  let calls = 0;
  const choose = async (books) => { calls++; return ['s2', 's3', 's4', 'a1'].map((x) => ({ book: books.find((b) => b.book_id === x), why: `why ${x}` })); };
  db.BookWish.rows.push({ id: 'w0', user_email: '972541234567@phone.shelf.is', title: 'Sam 6', author: '', book_id: 's6' });
  const first = await openBookPage(db, { id, device: mine });
  assert.deepEqual([first.picks, first.in_group, first.has_books], [null, true, false]);
  assert.ok(first.books.every((b) => !b.starred)); // what else is on their list isn't shown
  assert.deepEqual(await pickBooks(db, { id, device: other }, choose), { status: 'other_device' });

  // No answer from the model: still three, but asked again next time.
  const spare = await pickBooks(db, { id, device: mine }, async () => { throw new Error('busy'); });
  assert.equal(new Set(spare.picks.map((p) => p.id)).size, 3);
  const { picks } = await pickBooks(db, { id, device: mine }, choose);
  assert.deepEqual(picks.map((p) => p.id), ['s2', 'a1', 's3']); // more than one person's
  assert.deepEqual((await pickBooks(db, { id, device: mine }, choose)).picks, picks);
  assert.equal(calls, 1);
  assert.deepEqual((await openBookPage(db, { id, device: mine })).picks, picks);

  const starred = async () => (await openBookPage(db, { id, device: mine })).books.filter((b) => b.starred).map((b) => b.id);
  assert.deepEqual(await starOnPage(db, { id, device: other, book_id: 's2', want: true }), { status: 'other_device' });
  assert.deepEqual(await starOnPage(db, { id, device: mine, book_id: 's8', want: true }), { status: 'gone' }); // a private book
  assert.deepEqual(await starOnPage(db, { id, device: mine, book_id: 's2', want: true }), { status: 'ok' });
  assert.deepEqual(await starred(), ['s2']);
  assert.ok(db.BookWish.rows.at(-1).found_at); // free now, so nobody is told about it
  await starOnPage(db, { id, device: mine, book_id: 's6', want: false }); // starred elsewhere: stays
  await starOnPage(db, { id, device: mine, book_id: 's2', want: false });
  assert.deepEqual(db.BookWish.rows.map((w) => w.id), ['w0']);

  db.Book.rows.push({ id: 'd1', title: 'Mine', status: 'available', owner_email: '972541234567@phone.shelf.is' });
  assert.equal((await openBookPage(db, { id, device: mine })).has_books, true);
});

test('the invite page opens WhatsApp with a message that explains itself', async () => {
  const { db } = world();
  const typed = async (code) => decodeURIComponent((await joinPage(db, code)).chatUrl.split('text=')[1]);
  assert.match(await typed('samsam22'), /^Hi Dewey! Sam invited me to Shelf\. My invite code is SAMSAM22$/);
  assert.match(await typed('GRPGRP33'), /join Tuesday Club on Shelf\. My invite code is GRPGRP33$/);
  assert.match(await typed('ZZZZZZ99'), /^Hi Dewey! I was invited to Shelf/);
  assert.equal(await joinPage(db, '<script>'), null);
  db.User.rows[0].locale = 'he';
  assert.match(await typed('SAMSAM22'), /^היי דיואי! קיבלתי הזמנה ל-Shelf מ-Sam\. קוד ההזמנה שלי: SAMSAM22$/);
  db.LendingGroup.rows[0].name = '"><img src=x>';
  assert.doesNotMatch(render(await joinPage(db, 'GRPGRP33')), /<img/);
});

test('the person whose link it was can remove whoever used it', async () => {
  const { db, say } = world();
  await say('dana', 'Join SAMSAM22');
  assert.match((await say('sam', 'remove dana'))[0], /You and Dana Levi are no longer connected/);
  assert.equal(db.Connection.rows.length, 0);
});

test('a group link joins only the group, without making friends or showing phone numbers', async () => {
  const { db, say } = world();
  const r = await say('dana', 'Join GRPGRP33', { isNew: true });
  assert.match(r[0], /\n\nThe group is just getting started\. Send me one photo of 5 of your books and help it grow\.$/);
  assert.match(r[0], /You're in Tuesday Club, with 3 members/);
  assert.match(r[0], /all 7 books you can borrow: https:/);
  assert.match((await say('dana', 'books'))[0], /1\. Sam 6 \(Sam, Tuesday Club\)\n2\. Ari 1 \(Ari, Tuesday Club\)/); // owners take turns
  assert.equal(db.Connection.rows.length, 0);
  assert.equal(publicEmail('972541234567@phone.shelf.is', 'sam@x.com'), '');
  assert.equal(publicEmail('972541234567@phone.shelf.is', '972541234567@phone.shelf.is'), '972541234567@phone.shelf.is');
  assert.match((await say('dana', 'leave tuesday club'))[0], /You've left Tuesday Club/);
  const back = (await say('dana', 'Join GRPGRP33'))[0];
  assert.match(back, /You're in Tuesday Club/);
  assert.match(r[0], /\/watch\/en/);
  assert.doesNotMatch(back, /\/watch/); // once, and only while they're new
});

test('after an invite link, a photo is books to share, also after asking for one', async () => {
  for (const [code, first] of ['GRPGRP33', 'SAMSAM22'].flatMap((c) => [[c, []], [c, ['who has Sam 5?', 'yes']]])) {
    const { deps, say, states } = world();
    deps.reading = async () => ({ reading: [] });
    deps.findBooks = async (_u, { title }) => ({ mine: [{ book_id: 's5', title, owner: 'Sam', source: 'group', status: 'available' }], elsewhere: 0 });
    deps.identify = async () => ({ books: [{ title: 'Dune', author: '', visible_text: 'DUNE', confidence: 'high' }], unreadable_count: 0 });
    deps.lookup = async () => [{ found: true, title: 'Dune', author: 'Frank Herbert' }];
    deps.addBooks = async (_u, books) => ({ added: books, failed: [] });
    states.dana = { reading: { ask: 'start' }, updated_at: 'x' }; // said hi before joining
    await say('dana', `Join ${code}`, { isNew: true });
    for (const t of first) assert.doesNotMatch([await say('dana', t)].flat().map((x) => x.text ?? x)[0], /What book are you reading|Text "lend"/);
    assert.match((await say('dana', '', { images: [{ url: 'x' }] }))[0], /^✓ Added Dune/);
  }
});

test('an empty group asks for their books too; someone with books is not asked', async () => {
  const { db, say, deps } = world();
  db.Book.rows.length = 0;
  assert.match((await say('dana', 'Join GRPGRP33', { isNew: true }))[0], /you can be the first\.\n\nSend me one photo of 5 of your books and get the group started\.$/);
  await say('dana', 'leave tuesday club');
  deps.existingBooks = async () => [{ title: 'Dune' }];
  assert.doesNotMatch((await say('dana', 'Join GRPGRP33'))[0], /5 of your books/);
  await say('dana', 'leave tuesday club');
  deps.existingBooks = async () => [];
  for (let i = 0; i < 12; i++) db.Book.rows.push({ id: `n${i}`, title: `New ${i}`, status: 'available', owner_email: 'sam@x.com', created_date: 'x' });
  assert.match((await say('dana', 'Join GRPGRP33'))[0], /all 12 books you can borrow[^]*\n\nSend me one photo of 5 of your books and help the group grow\.$/);
});

test('links that must not work', async () => {
  const { db, say } = world();
  assert.match((await say('dana', 'Join ZZZZZZ99', { isNew: true }))[0], /doesn't work anymore/);
  assert.match((await say('sam', 'Join SAMSAM22'))[0], /your own invite link/);

  db.GroupMembership.rows[1].status = 'removed';
  assert.match((await say('ari', 'Join GRPGRP33'))[0], /can't join/);
  assert.equal(db.GroupMembership.rows[1].status, 'removed');

  db.LendingGroup.rows[0].join_link_active = false;
  assert.match((await say('dana', 'Join GRPGRP33'))[0], /doesn't work anymore/);

  db.User.rows[1].dewey_code = 'SAMSAM22'; // someone copied Sam's code onto their own account
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /doesn't work anymore/);
  assert.equal(db.Connection.rows.length, 0);
});

test('starting a group gives a message to forward, and its link works', async () => {
  const { db, say } = world();
  assert.match((await say('ari', 'start a group'))[0], /What should the group be called/);
  const r = await say('ari', 'Sunday Readers');
  assert.match(r[0], /Sunday Readers is ready/);
  const code = r[1].match(/shelf\.is\/join\/(\w{8})$/)[1];
  await say('dana', `Join ${code}`);
  assert.ok(db.GroupMembership.rows.some((m) => m.group_name === 'Sunday Readers' && m.user_name === 'Dana Levi'));
});

test('after an invitation, naming a group gives the invitation to that group', async () => {
  const { deps, say } = world();
  await say('ari', 'invite');
  let talk;
  deps.classify = async (_m, _asked, sofar) => { talk = sofar; return { intent: 'invite', group_name: 'the Tuesday club group' }; };
  assert.match((await say('ari', 'the Tuesday crowd, I mean'))[1], /join\/GRPGRP33/);
  assert.deepEqual(talk.map((t) => [t.q, t.kind]), [['invite', 'invite']]);
});

test('the message to forward waits until the one before it is on its way', async () => {
  const { whenSent } = await import('../server/agent/channels/twilio.js');
  const seen = ['queued', 'sending', 'sent', 'delivered'];
  await whenSent('SM1', { pause: 0, check: async () => ({ status: seen.shift() }) });
  assert.deepEqual(seen, ['delivered']);
  let n = 0;
  await whenSent('SM1', { pause: 0, tries: 3, check: async () => { n++; return { status: 'queued' }; } });
  assert.equal(n, 3);
});

test('inviting to a group, however they say which one', async () => {
  const { db, say } = world();
  db.GroupMembership.rows.push({ id: 'm9', group_id: 'g9', group_name: 'Books by the Sea', user_email: 'ari@x.com', role: 'member', status: 'active' });
  db.LendingGroup.rows.push({ id: 'g9', name: 'Books by the Sea', owner_email: 'sam@x.com', join_link_active: true, dewey_code: 'SEASEA44' });
  const sea = async (text) => assert.match((await say('ari', text))[1], /join\/SEASEA44/, text);
  assert.match((await say('ari', 'I want to invite a friend'))[0], /For a group you're in, text "invite to" and its name\.$/);
  await sea('To the Books by the sea group');
  await sea('Invite message for it');
  await sea('invite someone to Books by the Sea');
  await sea('invitation link for the books by the sea group please');
  assert.match((await say('ari', 'invite'))[1], /Let's borrow each other's books/);
  assert.match((await say('ari', 'invite my friends'))[1], /Let's borrow each other's books/);
  // Only naming one of their groups isn't an invitation.
  assert.doesNotMatch((await say('ari', 'what is there to read in Books by the Sea')).join(), /join\//);
});

test('"my group", with several groups and none named yet, asks which one', async () => {
  const { db, say } = world();
  assert.match((await say('ari', 'invite a friend to my group'))[1], /join\/GRPGRP33/);
  db.GroupMembership.rows.push({ id: 'm9', group_id: 'g9', group_name: 'Poets', user_email: 'ari@x.com', role: 'member', status: 'active' });
  db.LendingGroup.rows.push({ id: 'g9', name: 'Poets', owner_email: 'sam@x.com', join_link_active: true, dewey_code: 'SEASEA44' });
  const w = world();
  w.db.GroupMembership.rows.push(db.GroupMembership.rows.at(-1));
  w.db.LendingGroup.rows.push(db.LendingGroup.rows.at(-1));
  assert.match((await w.say('ari', 'invite a friend to my group'))[0], /^Which group\?/);
});

test('members hand out the group link too, unless an admin turned that off, and the only admin cannot leave', async () => {
  const { db, deps, say } = world();
  const [group] = db.LendingGroup.rows;
  assert.match((await say('ari', 'invite to Tuesday Club'))[1], /join\/GRPGRP33/);
  assert.match((await say('ari', 'group link'))[1], /join\/GRPGRP33/);
  deps.classify = async () => ({ intent: 'invite', group_name: 'Tuesday Club' });
  assert.match((await say('ari', 'I have someone for the Tuesday Club, how do they get in?'))[1], /join\/GRPGRP33/);
  delete deps.classify;
  assert.match((await say('dana', 'invite to Tuesday Club'))[0], /not in a group called Tuesday Club/);
  group.members_share = false;
  assert.match((await say('ari', 'invite to Tuesday Club'))[0], /Only an admin/);
  assert.match((await say('sam', 'invite to Tuesday Club'))[1], /join\/GRPGRP33/);
  Object.assign(group, { members_share: true, join_link_active: false });
  assert.match((await say('ari', 'invite to Tuesday Club'))[0], /Only an admin/);
  assert.match((await say('sam', 'invite to Tuesday Club'))[0], /turned off/);
  group.join_link_active = true;
  db.LendingGroup.rows.push({ id: 'g2', name: 'Sunday Club', join_link_active: true });
  db.GroupMembership.rows.push({ id: 'm3', group_id: 'g2', group_name: 'Sunday Club', user_email: 'ari@x.com', role: 'member', status: 'active' });
  assert.match((await say('ari', 'group link'))[0], /Which group\?[^]*Tuesday Club[^]*Sunday Club/);
  assert.match((await say('sam', 'invite to Tuesday Club'))[1], /join\/GRPGRP33/);
  assert.match((await say('sam', 'leave Tuesday Club'))[0], /only admin/);
});

test('a new link replaces the old one', async () => {
  const { say } = world();
  assert.match((await say('sam', 'invite'))[1], /join\/SAMSAM22/);
  assert.match((await say('sam', 'invite'))[1], /join\/SAMSAM22/);
  assert.doesNotMatch((await say('sam', 'new link'))[1], /SAMSAM22/);
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /doesn't work anymore/);
});

test('after the first books are in, Dewey offers the invite once', async () => {
  const { say, deps } = world();
  deps.identify = async () => ({ books: [{ title: 'Dune', author: '', visible_text: 'DUNE', confidence: 'high' }], unreadable_count: 0 });
  deps.lookup = async () => [{ found: true, title: 'Dune', author: 'Frank Herbert' }];
  deps.addBooks = async (_u, books) => ({ added: books, failed: [] });
  const first = await say('dana', '', { images: [{ url: 'x' }], isNew: true });
  assert.equal(first.length, 1);
  assert.match(first[0], /Reply "invite" and I'll write a message you can forward\.$/);
  assert.doesNotMatch((await say('dana', '', { images: [{ url: 'x' }] }))[0], /invite/);
  assert.match((await say('dana', 'invite'))[1], /shelf\.is\/join\//);
});

test('the whole flow works in Hebrew', async () => {
  const { say, states } = world();
  const he = /[\u0590-\u05FF]/;
  const started = await say('ari', 'לפתוח קבוצה בשם קוראים ביחד');
  assert.match(started[0], /הקבוצה קוראים ביחד מוכנה/);
  const text = joinText(started[1].match(/join\/(\w{8})$/)[1], 'he', { group: 'קוראים ביחד' });
  const joined = await say('dana', text, { isNew: true });
  assert.match(joined[0], /^היי Dana, אני דיואי/);
  assert.match(joined[0], /זה הספר שאפשר לקחת: https/);
  assert.match(joined[0].split('\n').at(-1), he);
  assert.equal(states.dana.lang, 'he');
  // An English link doesn't switch someone who already writes in Hebrew.
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /מחוברים עכשיו/);
  assert.match((await say('dana', 'ספרים'))[0], /7 ספרים שאפשר לקחת/);
  assert.match((await say('dana', 'עוד'))[0], /^6\. /);
  assert.match((await say('dana', 'ביטול'))[0], /כבר לא מחוברים/);
  assert.match((await say('dana', 'לצאת מהקבוצה קוראים ביחד'))[0], /יצאתם/);
  assert.deepEqual(readCommand('להזמין לקבוצה קוראים ביחד'), { type: 'invite_group', name: 'קוראים ביחד' });
  assert.deepEqual(readCommand('להזמין חברים'), { type: 'invite' });
  assert.deepEqual(readCommand('ביטול', { naming_group: true, last_join: {} }), { type: 'cancel_group' });
  assert.equal(readCommand('למישהו יש את הנסיך הקטן?'), null);
});

test('a friend joining alerts the inviter on WhatsApp once; a group join waits for sendGroupJoins', async () => {
  const { db, say } = world();
  const alerts = new Map();
  db.WhatsappLink = table([{ id: 'l', user_id: 'sam', phone: '+15550001111' }]);
  db.WhatsappContact = table([{ id: 'c', address: 'whatsapp:+15550001111', sender: 'whatsapp:+12165009420', lang: 'en' }]);
  db.WhatsappAlert = {
    create: async (d) => { if (alerts.has(d.id)) throw new Error('duplicate key'); alerts.set(d.id, d); },
    update: async () => {}, delete: async (id) => { alerts.delete(id); },
  };
  const sent = [];
  const saved = { fetch: globalThis.fetch, sid: process.env.TWILIO_ACCOUNT_SID, token: process.env.TWILIO_AUTH_TOKEN };
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' });
  const { templateName } = await import('../server/shared/whatsappTemplates.js');
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes('/Content')) return Response.json({ contents: [{ friendly_name: templateName('invite_joined', 'en'), sid: 'HX1' }] });
    sent.push(Object.fromEntries(new URLSearchParams(String(init.body))));
    return Response.json({ sid: 'SM1', status: 'queued' });
  };
  try {
    await say('dana', 'Join GRPGRP33');
    assert.equal(sent.length, 0);
    assert.deepEqual(db.NotificationQueue.rows.map((r) => [r.recipient_email, r.category]), [['sam@x.com', 'group_joined']]);
    await say('dana', 'Join SAMSAM22');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].To, 'whatsapp:+15550001111');
    assert.deepEqual(JSON.parse(sent[0].ContentVariables), { 1: 'Dana Levi' });
    await say('dana', 'undo');
    await say('dana', 'Join SAMSAM22');
    assert.equal(sent.length, 1);
  } finally {
    globalThis.fetch = saved.fetch;
    for (const [k, v] of [['TWILIO_ACCOUNT_SID', saved.sid], ['TWILIO_AUTH_TOKEN', saved.token]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

test('turning to something else instead of naming the group starts no group', async () => {
  const { db, deps, say } = world();
  deps.findBooks = async () => ({ mine: [], elsewhere: 0 });
  for (const [text, extra] of [['Find a book', { payload: 'dewey:find' }], ['lend', {}], ['who has Dune?', {}], ['hi', {}]]) {
    await say('ari', 'start a group');
    await say('ari', text, extra);
    assert.equal(db.LendingGroup.rows.length, 1, text);
  }
  await say('ari', 'start a group');
  await say('ari', 'Page Turners');
  assert.equal(db.LendingGroup.rows.at(-1).name, 'Page Turners');
});

test('messages people share start with the book emoji', () => {
  for (const lang of ['en', 'he', 'ar', 'de', 'es', 'fr', 'hi', 'pt', 'zh']) {
    for (const text of [friendMessage('AB12CD34', lang), groupMessage('AB12CD34', 'Page Turners', lang)]) {
      assert.ok(text.startsWith('📚 '), text);
    }
  }
});

test('someone without a name is never shown by their placeholder address', async () => {
  const { personName } = await import('../server/shared/groups.js');
  const wa = 'wa-3f9c@phone.shelf.is';
  assert.equal(personName('Dana', wa), 'Dana');
  assert.equal(personName('', wa), 'Someone from WhatsApp');
  assert.equal(personName(wa, wa), 'Someone from WhatsApp'); // saved as the name in older records
  assert.equal(personName(null, 'dana@x.com'), 'dana@x.com');
  assert.equal(personName('', ''), '');
  assert.equal(personName('', wa, translator('he').t), 'מישהו מ-WhatsApp');
});
