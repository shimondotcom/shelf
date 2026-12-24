// Joining, browsing and inviting through Dewey: the chat side (server/agent/invite.js) and
// the rules behind the links (functions/shared/invites.ts), on an in-memory database.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js'); // the Deno.env shim the ported code reads
const { newCode, readJoinCode, groupInvite, friendMessage, groupMessage } = await import('../server/shared/invites.js');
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
    Connection: table(), Notification: table(),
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

test('a friend link connects a new person, shows books at once, and takes several requests', async () => {
  const { db, say, asked } = world();
  const r = await say('dana', 'Join SAMSAM22', { isNew: true });
  assert.match(r[0], /^Hi Dana, I'm Dewey/);
  assert.match(r[0], /You and Sam are connected/);
  assert.match(r[0], /Sam has 6 books you can borrow:\n1\. Sam 6\n/);
  assert.match(r[0], /"more" for 1 more/);
  assert.doesNotMatch(r[0], /Lent|Private|https?:/);
  assert.match(r[1], /send me a photo/);
  assert.equal(db.Connection.rows.length, 1);
  assert.equal(db.Notification.rows[0].recipient_email, 'sam@x.com');

  assert.match((await say('dana', 'more'))[0], /^6\. Sam 1/);
  assert.match((await say('dana', '6'))[0], /Asked sam for Sam 1/);
  assert.match((await say('dana', '2'))[0], /Asked sam for Sam 5/);
  assert.deepEqual(asked, ['s1', 's5']);

  assert.match((await say('dana', 'join samsam22'))[0], /already connected/);
  assert.equal(db.Connection.rows.length, 1);
  assert.match((await say('dana', 'undo'))[0], /no longer connected/);
  assert.equal(db.Connection.rows.length, 0);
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
  assert.match(r[0], /You're in Tuesday Club, with 3 members/);
  assert.match(r[0], /1\. Sam 6 \(sam\)\n2\. Ari 1 \(ari\)/); // owners take turns
  assert.equal(db.Connection.rows.length, 0);
  assert.equal(publicEmail('972541234567@phone.shelf.is', 'sam@x.com'), '');
  assert.equal(publicEmail('972541234567@phone.shelf.is', '972541234567@phone.shelf.is'), '972541234567@phone.shelf.is');
  assert.match((await say('dana', 'leave tuesday club'))[0], /You've left Tuesday Club/);
  assert.match((await say('dana', 'Join GRPGRP33'))[0], /You're in Tuesday Club/);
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
  const code = r[1].match(/wa\.me\/\d+\?text=Join%20(\w{8})$/)[1];
  await say('dana', `Join ${code}`);
  assert.ok(db.GroupMembership.rows.some((m) => m.group_name === 'Sunday Readers' && m.user_name === 'Dana Levi'));
});

test('only admins hand out the group link, and the only admin cannot leave', async () => {
  const { say } = world();
  assert.match((await say('ari', 'invite to Tuesday Club'))[0], /Only an admin/);
  assert.match((await say('sam', 'invite to Tuesday Club'))[1], /Join%20GRPGRP33/);
  assert.match((await say('sam', 'leave Tuesday Club'))[0], /only admin/);
});

test('a new link replaces the old one', async () => {
  const { say } = world();
  assert.match((await say('sam', 'invite'))[1], /Join%20SAMSAM22/);
  assert.match((await say('sam', 'invite'))[1], /Join%20SAMSAM22/);
  assert.doesNotMatch((await say('sam', 'new link'))[1], /SAMSAM22/);
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /doesn't work anymore/);
});

test('after the first books are in, Dewey offers the invite once', async () => {
  const { say, deps } = world();
  deps.identify = async () => ({ books: [{ title: 'Dune', author: '', visible_text: 'DUNE', confidence: 'high' }], unreadable_count: 0 });
  deps.lookup = async () => [{ found: true, title: 'Dune', author: 'Frank Herbert' }];
  deps.addBooks = async (_u, books) => ({ added: books, failed: [] });
  const first = await say('dana', '', { images: [{ url: 'x' }], isNew: true });
  assert.equal(first.length, 3);
  assert.match(first[2], /wa\.me/);
  assert.equal((await say('dana', '', { images: [{ url: 'x' }] })).length, 1);
});

test('the whole flow works in Hebrew', async () => {
  const { say, states } = world();
  const he = /[\u0590-\u05FF]/;
  const started = await say('ari', 'לפתוח קבוצה בשם קוראים ביחד');
  assert.match(started[0], /הקבוצה קוראים ביחד מוכנה/);
  const text = decodeURIComponent(started[1].match(/text=(\S+)$/)[1]);
  assert.match(text, /^הצטרפות [A-Z0-9]{8}$/);
  const joined = await say('dana', text, { isNew: true });
  assert.match(joined[0], /^היי Dana, אני דיואי/);
  assert.match(joined[0], /1\. Ari 1 \(ari\)/);
  assert.match(joined[1], he);
  assert.equal(states.dana.lang, 'he');
  // An English link doesn't switch someone who already writes in Hebrew.
  assert.match((await say('dana', 'Join SAMSAM22'))[0], /מחוברים עכשיו/);
  assert.match((await say('dana', 'ספרים'))[0], /7 ספרים שאפשר לשאול/);
  assert.match((await say('dana', 'עוד'))[0], /^6\. /);
  assert.match((await say('dana', 'ביטול'))[0], /כבר לא מחוברים/);
  assert.match((await say('dana', 'לצאת מהקבוצה קוראים ביחד'))[0], /יצאתם/);
  assert.deepEqual(readCommand('להזמין לקבוצה קוראים ביחד'), { type: 'invite_group', name: 'קוראים ביחד' });
  assert.deepEqual(readCommand('להזמין חברים'), { type: 'invite' });
  assert.deepEqual(readCommand('ביטול', { naming_group: true, last_join: {} }), { type: 'cancel_group' });
  assert.equal(readCommand('למישהו יש את הנסיך הקטן?'), null);
});

test('a friend joining alerts the inviter on WhatsApp once; a group join does not', async () => {
  const { db, say } = world();
  const alerts = new Map();
  db.WhatsappLink = table([{ id: 'l', user_id: 'sam', phone: '+15550001111' }]);
  db.WhatsappContact = table([{ id: 'c', address: 'whatsapp:+15550001111', sender: 'whatsapp:+15559990000', lang: 'en' }]);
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

test('messages people share carry no emoji, which WhatsApp on a computer garbles', () => {
  for (const lang of ['en', 'he']) {
    for (const text of [friendMessage('AB12CD34', lang), groupMessage('AB12CD34', 'Page Turners', lang)]) {
      assert.doesNotMatch(text, /[\u{10000}-\u{10FFFF}]/u);
    }
  }
});
