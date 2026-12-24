// Connecting a WhatsApp number to a web account (server/agent/link.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { askAboutClaim, handleLinking, maskEmail } = await import('../server/agent/link.js');
const { newLinkCode, readLinkCode } = await import('../server/shared/whatsapp.js');

const PHONE = '+972541234567';
const from = `whatsapp:${PHONE}`;
const ann = { id: 'ann', email: 'ann@example.com' };
const bob = { id: 'bob', email: 'bob@example.com' };
const phoneOnly = { id: 'phone', email: 'wa-0123456789abcdef@phone.shelf.is' };
const CODE = 'SHELF-ABCD2345';

function fakeStore({ current = null, ttl = 60_000 } = {}) {
  const users = { ann, bob, phone: phoneOnly };
  const s = {
    current,
    codes: [{ id: 'c1', code: CODE, user_id: 'ann', phone: null, expires_at: new Date(Date.now() + ttl).toISOString() }],
    linkedUser: async () => s.current,
    getUser: async (id) => users[id] || null,
    findCode: async (code) => s.codes.find((c) => c.code === code) || null,
    heldCode: async (phone) => s.codes.find((c) => c.phone === phone) || null,
    hold: async (id, phone) => { s.codes.find((c) => c.id === id).phone = phone; },
    holdNew: async (user_id, phone) => { s.codes.push({ id: 'claim', code: 'claim-x', user_id, phone, expires_at: new Date(Date.now() + ttl).toISOString() }); },
    dropCode: async (id) => { s.codes = s.codes.filter((c) => c.id !== id); },
    link: async (phone, id) => { const merged = s.current?.id === 'phone'; s.current = users[id]; return { merged }; },
    unlink: async () => { s.current = null; },
  };
  return s;
}
const send = (store, text) => handleLinking({ from, text }, store);

test('codes are read out of any message', () => {
  const code = newLinkCode();
  assert.equal(readLinkCode(`חיבור חשבון Shelf שלי: ${code}`), code);
  assert.equal(readLinkCode(`connect ${code.toLowerCase()}.`), code);
  assert.equal(readLinkCode('anyone have Shelf-Life?'), null);
  assert.equal(readLinkCode('SHELF-ABCD23456'), null);
});

test('a new number connects at once', async () => {
  const s = fakeStore();
  assert.match((await send(s, `Connect my Shelf account: ${CODE}`)).reply, /Connected to a•••@example\.com/);
  assert.equal(s.current, ann);
});

test('a number with its own shelf is only joined after a yes', async () => {
  const s = fakeStore({ current: phoneOnly });
  assert.match((await send(s, CODE)).reply, /Move everything/);
  assert.equal(s.current, phoneOnly);
  assert.match((await send(s, 'Yes!')).reply, /Done/);
  assert.equal(s.current, ann);
});

test('no, or any other message, leaves the accounts apart', async () => {
  for (const answer of ['no', 'anyone have Emma?']) {
    const s = fakeStore({ current: bob });
    assert.match((await send(s, CODE)).reply, /Switch it/);
    await send(s, answer);
    assert.deepEqual(await send(s, 'yes'), {});
    assert.equal(s.current, bob);
  }
});

test('expired and unknown codes do nothing', async () => {
  const s = fakeStore({ ttl: -1 });
  assert.match((await send(s, CODE)).reply, /expired/);
  assert.match((await send(s, 'SHELF-ZZZZ9999')).reply, /expired/);
  assert.equal(s.current, null);
});

test('a code waiting for one number is no use to another', async () => {
  const s = fakeStore({ current: phoneOnly });
  await send(s, CODE);
  assert.match((await handleLinking({ from: 'whatsapp:+15550001111', text: CODE }, s)).reply, /expired/);
});

test('a number typed on a profile needs its owner to agree', async () => {
  const yes = fakeStore();
  assert.match(await askAboutClaim({ from }, bob, yes), /b•••@example\.com.*Is that you/);
  assert.match(await askAboutClaim({ from, text: 'Join K7QP2MX4' }, bob, yes), /Then send that again/); // an invite link
  await send(yes, 'כן');
  assert.equal(yes.current, bob);

  const no = fakeStore();
  await askAboutClaim({ from }, bob, no);
  assert.deepEqual(await send(no, 'no'), { ownShelf: true });
  assert.equal(no.current, null);
});

test('disconnect works for web accounts, not WhatsApp-only ones', async () => {
  const web = fakeStore({ current: ann });
  assert.match((await send(web, 'disconnect')).reply, /Disconnected/);
  assert.equal(web.current, null);
  assert.deepEqual(await send(fakeStore({ current: phoneOnly }), 'disconnect'), {});
});

test('answers in the language they write in', async () => {
  const he = fakeStore({ current: phoneOnly });
  assert.match((await send(he, `חיבור חשבון Shelf שלי: ${CODE}`)).reply, /להעביר/);
  assert.match((await send(he, 'כן')).reply, /סיימנו/);
  assert.match((await send(he, 'ניתוק')).reply, /נותק/);
});

test('masked emails', () => assert.equal(maskEmail('sam@example.com'), 's•••@example.com'));
