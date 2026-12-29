import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 'token';

const { TEMPLATES, LANGS, templateContent, templateName } = await import('../server/shared/whatsappTemplates.js');
const { sendAlert, syncTemplates, cleanVar, hasInbox, alsoEmail, connectButton } = await import('../server/shared/whatsappAlerts.js');
const { setPublic } = await import('../server/shared/publicGroups.js');
const { alertCommand, lendButton, noteInbound, firstNotice, withNotice, handleAlertReply } = await import('../server/agent/alerts.js');

// A small in-memory stand-in for the entity API.
function memory(seed = {}) {
  const tables = {};
  let n = 0;
  return new Proxy({}, {
    get: (_, name) => {
      const rows = (tables[name] ||= [...(seed[name] || [])]);
      return {
        rows,
        filter: async (q) => rows.filter((r) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : r[k] === v))),
        get: async (id) => { const r = rows.find((x) => x.id === id); if (!r) throw new Error('not found'); return r; },
        create: async (d) => {
          if (d.id && rows.some((r) => r.id === d.id)) throw new Error('duplicate key value violates unique constraint');
          const r = { id: `r${++n}`, ...d }; rows.push(r); return r;
        },
        update: async (id, d) => Object.assign(rows.find((r) => r.id === id), d),
        delete: async (id) => { rows.splice(rows.findIndex((r) => r.id === id), 1); },
      };
    },
  });
}
const apiFor = (entities) => ({ asServiceRole: { entities } });

let calls = [];
let contents = [];
let failSend = false;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), method: init.method || 'GET', body: init.body });
  if (String(url).includes('maps.googleapis')) return json({ status: 'OK', results: [{ types: ['locality'], address_components: [{ long_name: 'Jerusalem', short_name: 'Jerusalem', types: ['locality'] }], geometry: { location: { lat: 31.77, lng: 35.21 } } }] });
  if (String(url).includes('/ApprovalRequests/')) return json({ status: 'received', category: 'UTILITY' });
  if (String(url).includes('/ContentAndApprovals')) return json({ contents });
  if (String(url).includes('/v1/Content?')) return json({ contents });
  if (String(url).endsWith('/v1/Content')) return json({ sid: 'HXnew' }, 201);
  if (String(url).includes('/Messages.json')) return failSend ? json({ message: 'nope' }, 400) : json({ sid: 'SM1', status: 'queued' }, 201);
  throw new Error(`unexpected ${url}`);
};
const everyTemplate = Object.keys(TEMPLATES).flatMap((k) => LANGS.map((l) => ({ friendly_name: templateName(k, l), sid: `HX_${k}_${l}`, approval_requests: { status: 'approved' } })));

test('templates follow WhatsApp\'s rules', () => {
  for (const kind of Object.keys(TEMPLATES)) {
    for (const lang of LANGS) {
      const c = templateContent(kind, lang);
      const type = Object.values(c.types)[0];
      const label = `${kind} ${lang}`;
      assert.match(c.friendly_name, /^[a-z0-9_]+$/, label);
      assert.ok(type.body.length <= 1024, label);
      // Only for wording Meta approves; in a chat anything goes.
      if (!TEMPLATES[kind].sessionOnly) assert.doesNotMatch(type.body, /^\s*\{\{|\}\}[\s.!?]*$/, `${label}: starts or ends with a variable`);
      assert.doesNotMatch(type.body, /\}\}\s*\{\{/, label);
      if (!TEMPLATES[kind].sessionOnly) assert.doesNotMatch(type.body, /\n/, label);
      const used = [...new Set(JSON.stringify(type).match(/\{\{\d+\}\}/g))].map((v) => Number(v.slice(2, -2))).sort();
      assert.deepEqual(used, TEMPLATES[kind].samples.map((_, i) => i + 1), `${label}: variables match samples`);
      for (const b of type.actions || []) assert.ok(b.title.length <= 20, label);
    }
  }
});

const person = { id: 'u1', email: 'dana@example.com', phone_number: '054-123-4567' };
const link = { id: 'l1', phone: '+972541234567', user_id: 'u1' };
const contactRow = { id: 'c1', address: 'whatsapp:+972541234567', sender: 'whatsapp:+12165009420', user_email: person.email, last_inbound_at: '2026-12-01' };

test('an alert goes out once, as a template, in the person\'s language', async () => {
  contents = everyTemplate; calls = [];
  const e = memory({ WhatsappLink: [link], User: [{ ...person, locale: 'he' }], WhatsappContact: [contactRow] });
  const args = [apiFor(e), 'Dana@Example.com', 'borrow_request', ['Sam\nLee', 'Piranesi', 'req1'], { key: 'borrow_request:req1' }];
  assert.equal(await sendAlert(...args), true);
  const sent = new URLSearchParams(calls.find((c) => c.url.includes('/Messages.json')).body);
  assert.equal(sent.get('To'), contactRow.address);
  assert.equal(sent.get('ContentSid'), 'HX_borrow_request_he');
  assert.equal(sent.get('Body'), null);
  assert.deepEqual(JSON.parse(sent.get('ContentVariables')), { 1: '\u2068Sam Lee\u2069', 2: '\u2068Piranesi\u2069', 3: 'req1' });
  assert.equal(await sendAlert(...args), 'already');
  assert.equal(calls.filter((c) => c.url.includes('/Messages.json')).length, 1);
});

test('members hear a group is becoming public in the plain words when the cheerful ones can\'t reach them', async () => {
  const kinds = [];
  process.env.PUBLIC_GROUP_NOTICE = 'true'; // off for now
  for (const approval_requests of [{ status: 'approved' }, { status: 'approved', category: 'MARKETING' }, { status: 'pending' }]) {
    contents = everyTemplate.map((c) => (c.friendly_name.startsWith('shelf_group_public_books') ? { ...c, approval_requests } : c));
    await syncTemplates({ submit: true }); calls = []; // forgets the list it remembered
    const us = { ...contactRow, address: 'whatsapp:+12125550100' };
    const e = memory({ WhatsappLink: [{ ...link, phone: '+12125550100' }], User: [{ ...person, locale: 'en' }], WhatsappContact: [us] });
    const group = { id: 'g1', name: 'Club', city: { name: 'Jerusalem', lat: 31.77, lng: 35.21 } };
    e.GroupMembership.rows.push({ id: 'm1', group_id: 'g1', user_email: person.email, status: 'active' });
    e.LendingGroup.rows.push({ ...group, city: null });
    await setPublic(apiFor(e), { ...group, city: null }, { email: 'admin@example.com' }, 'Jerusalem', 'en');
    kinds.push(calls.filter((c) => c.url.includes('/Messages.json')).map((c) => new URLSearchParams(c.body).get('ContentSid')));
  }
  delete process.env.PUBLIC_GROUP_NOTICE;
  assert.deepEqual(kinds, [['HX_group_public_books_en'], ['HX_group_public_en'], ['HX_group_public_en']]);
});

test('someone who wrote today gets no introduction, with or without buttons', async () => {
  const recent = { ...contactRow, last_inbound_at: new Date().toISOString() };
  const go = async (kind, values, locale) => {
    contents = everyTemplate; calls = [];
    const e = memory({ WhatsappLink: [link], User: [{ ...person, locale }], WhatsappContact: [recent] });
    assert.equal(await sendAlert(apiFor(e), person.email, kind, values, { key: `${kind}:${locale}` }), true);
    return new URLSearchParams(calls.find((c) => c.url.includes('/Messages.json')).body);
  };
  assert.equal((await go('invite_joined', ['Sam Lee'], 'en')).get('Body'), 'Sam Lee joined through your invite link and can now see your books. To undo it, reply "remove" and their name.');
  assert.match((await go('invite_joined', ['Sam Lee'], 'he')).get('Body'), /^הצטרפות חדשה/);
  const sent = await go('borrow_request', ['Sam Lee', 'Piranesi', 'req1'], 'en');
  assert.equal(sent.get('ContentSid'), 'HXnew');
  assert.deepEqual(JSON.parse(sent.get('ContentVariables')), { 1: 'Sam Lee', 2: 'Piranesi', 3: 'req1' });
  const made = JSON.parse(calls.find((c) => c.method === 'POST' && c.url.endsWith('/v1/Content')).body);
  assert.equal(made.friendly_name, 'shelf_borrow_request_en_v1_chat');
  assert.match(made.types['twilio/quick-reply'].body, /^\{\{1\}\} asked to borrow/);
  assert.equal(made.types['twilio/quick-reply'].actions[0].id, 'lend:approve:{{3}}');
});

test('someone who last wrote to an older number of Dewey\'s hears from the current one, as a template', async () => {
  contents = everyTemplate; calls = [];
  const before = { ...contactRow, sender: 'whatsapp:+15550001111', last_inbound_at: new Date().toISOString() };
  const e = memory({ WhatsappLink: [link], User: [{ ...person, locale: 'en' }], WhatsappContact: [before] });
  assert.equal(await sendAlert(apiFor(e), person.email, 'borrow_request', ['Sam Lee', 'Piranesi', 'req1'], { key: 'k', recentText: () => 'plain words' }), true);
  const sent = new URLSearchParams(calls.find((c) => c.url.includes('/Messages.json')).body);
  assert.equal(sent.get('From'), 'whatsapp:+12165009420');
  assert.equal(sent.get('ContentSid'), 'HX_borrow_request_en');
  assert.equal(sent.get('Body'), null);
});

test('plain words for someone who wrote today, sent once', async () => {
  calls = [];
  const api = apiFor(memory({ WhatsappLink: [link], User: [person], WhatsappContact: [{ ...contactRow, last_inbound_at: new Date().toISOString() }] }));
  const opts = { key: 'let_in:x', recentText: () => 'There is room for you now' };
  assert.equal(await sendAlert(api, person.email, 'let_in', [], opts), true);
  assert.equal(await sendAlert(api, person.email, 'let_in', [], opts), 'already');
  assert.equal(calls.length, 1);
  assert.equal(new URLSearchParams(calls[0].body).get('Body'), 'There is room for you now');
});

test('added to a group: the books and the request only for someone who wrote today', async () => {
  const { tellAdded } = await import('../server/shared/groups.js');
  const { FEW } = await import('../server/agent/groupBooks.js');
  const send = async (last_inbound_at, { locale = 'en', count = 2 } = {}) => {
    contents = everyTemplate; calls = [];
    const books = Array.from({ length: count }, (_, i) => ({ id: `b${i}`, title: 'x', status: 'available', owner_email: 'noa@example.com' }));
    const api = apiFor(memory({
      WhatsappLink: [link], User: [{ ...person, locale, alert_channel: 'whatsapp' }], WhatsappContact: [{ ...contactRow, last_inbound_at }],
      Notification: [], Book: books, GroupMembership: [{ id: 'm0', group_id: 'g', user_email: 'noa@example.com', status: 'active' }],
    }));
    assert.equal(await tellAdded(api, { id: 'm1', user_email: person.email }, { id: 'g', name: 'Book Club' }, { full_name: 'Noa Levi', email: 'noa@example.com' }), true);
    const sent = new URLSearchParams(calls.find((c) => c.url.includes('/Messages.json')).body);
    return { sid: sent.get('ContentSid'), vars: JSON.parse(sent.get('ContentVariables')) };
  };
  const today = await send(new Date().toISOString());
  assert.equal(today.sid, 'HX_group_added_books_en');
  assert.equal(today.vars[4], 'There are 2 books you can borrow. Text "books" to see them. The group is just getting started. Send me one photo of 5 of your books and help it grow.');
  const later = await send('2026-12-01');
  assert.equal(later.sid, 'HX_group_added_en');
  assert.deepEqual(later.vars, { 1: 'Noa Levi', 2: 'Book Club', 3: 'm1' });
  // Nothing is cut off in any language.
  for (const locale of ['he', 'ar', 'es', 'fr', 'de', 'hi', 'pt', 'zh']) {
    for (const count of [0, 1, FEW - 1, FEW]) {
      const { vars } = await send(new Date().toISOString(), { locale, count });
      assert.doesNotMatch(vars[4], /…/, `${locale} ${count}`);
    }
  }
});

test('no alert without a matching, active WhatsApp number', async () => {
  const cases = [
    { User: [person] },
    { User: [person], WhatsappContact: [{ ...contactRow, stopped_at: '2026-12-02' }] },
    { User: [person], WhatsappContact: [contactRow], WhatsappLink: [] }, // only typed on the profile
    { User: [person], WhatsappContact: [contactRow], WhatsappLink: [{ ...link, phone: '+15551234567' }] },
    { User: [{ ...person, disabled: true }], WhatsappContact: [contactRow] },
  ];
  calls = [];
  for (const seed of cases) {
    assert.equal(await sendAlert(apiFor(memory({ WhatsappLink: [link], ...seed })), person.email, 'due_today', ['A', 'B'], { key: 'k' }), false);
  }
  assert.equal(calls.length, 0);
});

test('a failed send does not throw and can be retried', async () => {
  const e = memory({ WhatsappLink: [link], User: [person], WhatsappContact: [contactRow] });
  failSend = true;
  assert.equal(await sendAlert(apiFor(e), person.email, 'due_today', ['A', 'B'], { key: 'k' }), false);
  failSend = false;
  assert.equal(await sendAlert(apiFor(e), person.email, 'due_today', ['A', 'B'], { key: 'k' }), true);
});

test('submitting templates creates and submits only what is missing', async () => {
  contents = everyTemplate.slice(1).map((c) => ({ ...c, approval_requests: { status: 'approved' } }));
  calls = [];
  const rows = await syncTemplates({ submit: true });
  assert.equal(rows.length, everyTemplate.length - LANGS.length * Object.values(TEMPLATES).filter((d) => d.later).length);
  assert.ok(!rows.some((r) => r.name.startsWith('shelf_group_public_books'))); // not in use yet
  assert.equal(calls.filter((c) => c.method === 'POST').length, 2); // create + submit
  assert.equal(rows[0].status, 'received');
  assert.equal(rows.find((r) => r.name.includes('handover')).status, 'no approval needed');
  calls = []; contents = [];
  assert.ok((await syncTemplates()).every((r) => r.status === 'missing'));
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('STOP and START, in both languages', async () => {
  assert.equal(alertCommand('Stop.'), 'stop');
  assert.equal(alertCommand('עצור'), 'stop');
  assert.equal(alertCommand('START'), 'start');
  assert.equal(alertCommand('stop by the library'), null);
  const entities = memory({ WhatsappContact: [{ ...contactRow }] });
  const row = entities.WhatsappContact.rows[0];
  const contact = { ...row, lang: 'en' };
  await handleAlertReply({ user: person, contact, text: 'stop' }, { entities });
  assert.ok(row.stopped_at);
  await handleAlertReply({ user: person, contact, text: 'start' }, { entities });
  assert.equal(row.stopped_at, null);
});

test('the first message is remembered, with one notice about alerts', async () => {
  const entities = memory();
  const inbound = { from: contactRow.address, to: contactRow.sender, text: 'שלום' };
  const c = await noteInbound(person, inbound, { entities });
  assert.equal(c.lang, 'he');
  assert.match(await firstNotice(c, person, { entities }), /עצור/);
  const title = await noteInbound(person, { ...inbound, text: 'Piranesi' }, { entities });
  assert.equal(title.lang, 'he'); // a title says nothing about their language
  const again = await noteInbound(person, { ...inbound, text: 'anyone have Piranesi?' }, { entities });
  assert.equal(again.lang, 'en'); // follows the conversation, like Dewey's other replies
  assert.equal(await firstNotice(again, person, { entities }), null);
  // Someone told about alerts before chats were kept hears only that, once.
  entities.WhatsappAlert.rows.splice(entities.WhatsappAlert.rows.findIndex((r) => r.id.startsWith('keeps-memory:')), 1);
  const later = await firstNotice(again, person, { entities });
  assert.match(later, /^I remember our chats.*forget them.* shelf\.is\/privacy Shelf is for people 18 and over\.$/);
  assert.equal(await firstNotice(again, person, { entities }), null);
  assert.equal(entities.WhatsappContact.rows.length, 1);
});

test('the notice goes inside a reply, not as one more message', () => {
  assert.deepEqual(withNotice(['✓ Added Dune.'], null), ['✓ Added Dune.']);
  assert.deepEqual(withNotice(['✓ Added Dune.'], 'N'), ['✓ Added Dune.\n\nN']);
  assert.deepEqual(withNotice([{ text: 'Like this', image: 'i' }], 'N'), [{ text: 'Like this\n\nN', image: 'i' }]);
  const invite = 'Join me: https://shelf.is/join/ABCDEFGH'; // forwarded to friends, so it stays as it is
  assert.deepEqual(withNotice(['Forward this next message.', invite], 'N'), ['Forward this next message.\n\nN', invite]);
  assert.deepEqual(withNotice(['x'.repeat(1550)], 'N').length, 2);
});

test('email, WhatsApp or both', async () => {
  for (const t of ['WhatsApp only', 'only whatsapp.', 'רק וואטסאפ', 'רק בוואטסאפ']) assert.equal(alertCommand(t), 'whatsapp', t);
  for (const t of ['Email only', 'only by email', 'רק מייל', 'רק במייל', 'רק אימייל']) assert.equal(alertCommand(t), 'email', t);
  for (const t of ['WhatsApp and email', 'email and WhatsApp', 'וואטסאפ ומייל']) assert.equal(alertCommand(t), 'both', t);
  for (const t of ['both', 'email', 'whatsapp', 'anyone have Email Only?']) assert.equal(alertCommand(t), null, t);

  contents = everyTemplate;
  const entities = memory({ WhatsappLink: [link], User: [{ ...person }], WhatsappContact: [{ ...contactRow }] });
  const api = apiFor(entities);
  const user = entities.User.rows[0];
  const row = entities.WhatsappContact.rows[0];
  const say = (text) => handleAlertReply({ user, contact: { ...row, lang: 'en' }, text }, { entities });
  let n = 0;
  // [did the alert go out, does the email go out too]
  const send = async () => {
    const alerted = await sendAlert(api, person.email, 'due_today', ['A', 'B'], { key: `ch${++n}` });
    return [alerted, await alsoEmail(api, person.email, alerted)];
  };
  assert.deepEqual(await send(), [true, true]);
  assert.match((await say('WhatsApp only'))[0], /only here/);
  assert.deepEqual(await send(), [true, false]);
  assert.equal(await alsoEmail(api, person.email, 'already'), false);
  failSend = true;
  assert.deepEqual(await send(), [false, true]); // nobody misses a message
  failSend = false;
  assert.match((await say('stop'))[0], /still come by email/);
  assert.deepEqual(await send(), [false, true]);
  await say('start');
  assert.deepEqual(await send(), [true, false]);
  await say('email only');
  assert.deepEqual(await send(), [false, true]);
  assert.doesNotMatch(await firstNotice({ ...row, lang: 'en' }, user, { entities }), /message you here about/);
  assert.match((await say('start'))[0], /by email too/);
  assert.deepEqual(await send(), [true, true]);

  // Joined over WhatsApp: there is no email to choose.
  const phoneOnly = { id: 'u9', email: 'wa-1@phone.shelf.is' };
  const answer = await handleAlertReply({ user: phoneOnly, contact: { ...row, lang: 'en' }, text: 'email only' }, { entities });
  assert.match(answer[0], /don't have an email/);
  assert.equal(await alsoEmail(api, phoneOnly.email, false), false);
});

test('the WhatsApp button in an email is only for people who have not connected', async () => {
  const t = (s) => s;
  const button = (seed, email = person.email) => connectButton(apiFor(memory(seed)), email, t, '/dashboard?tab=lending');
  const b = await button({ User: [person] }); // has a typed number, which doesn't count
  assert.match(b.url, /\/connect-whatsapp\?again=1&open=1&next=%2Fdashboard%3Ftab%3Dlending$/);
  assert.doesNotMatch(b.url, /SHELF-/);
  assert.equal(await button({ User: [person], WhatsappLink: [link] }), null);
  assert.equal(await button({ User: [person] }, 'nobody@example.com'), null);
  assert.equal(await button({ User: [{ id: 'u9', email: 'wa-1@phone.shelf.is' }] }, 'wa-1@phone.shelf.is'), null);
});

test('a template Meta has not approved only goes to people who wrote in the last day', async () => {
  const { sendTemplate } = await import('../server/shared/whatsappAlerts.js');
  contents = [{ friendly_name: templateName('due_today', 'en'), sid: 'HX1', approval_requests: { status: 'pending' } }];
  await syncTemplates({ submit: true }); // forgets what Twilio had before
  const to = (last_inbound_at) => sendTemplate({ ...contactRow, lang: 'en', last_inbound_at }, 'due_today', ['A', 'B']);
  await assert.rejects(to('2026-12-01'), /approved/);
  assert.ok((await to(new Date().toISOString())).sid);
});

test('tapping a button answers the borrow request', async () => {
  assert.deepEqual(lendButton('lend:approve:abc123'), { action: 'approve', requestId: 'abc123' });
  assert.equal(lendButton('other'), null);
  const entities = memory({ LendingRequest: [{ id: 'req1', requester_name: 'Sam', requester_phone: '+1555', book_title: 'Piranesi' }] });
  const contact = { ...contactRow, lang: 'en' };
  const asked = [];
  const sent = [];
  const deps = { entities, invoke: async (...a) => asked.push(a), send: async (...a) => sent.push(a) };
  const tap = (payload, d = deps) => handleAlertReply({ user: person, contact, text: 'Approve', payload }, d);

  assert.deepEqual(await tap('lend:approve:req1'), []); // the question with buttons says it all
  assert.deepEqual(asked[0], ['respondLendingRequest', { request_id: 'req1', action: 'approve' }, { actorEmail: person.email }]);
  assert.equal(sent[0][1], 'handover');
  assert.match((await tap('lend:reject:req1'))[0], /can't lend/);
  assert.match((await tap('lend:handover:req1'))[0], /marked as lent/);
  assert.match((await tap('lend:approve:nope'))[0], /can't find/);
  const conflict = { ...deps, invoke: async () => { throw Object.assign(new Error('x'), { status: 409 }); } };
  assert.match((await tap('lend:approve:req1', conflict))[0], /already answered/);
  assert.match((await tap('lend:approve:req1', { ...deps, send: async () => { throw new Error('x'); } }))[0], /told Sam/);
  assert.equal(await handleAlertReply({ user: person, contact, text: 'hello' }, deps), null);
});

test('helpers', () => {
  assert.equal(hasInbox('97254@phone.shelf.is'), false);
  assert.equal(hasInbox('a@b.com'), true);
  assert.equal(cleanVar(''), '-');
  assert.equal(cleanVar('x'.repeat(500)).length, 200);
});
