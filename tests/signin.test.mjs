// Signing in to the website with WhatsApp (server/signIn.js, server/agent/signin.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { answerRequest, finishSignIn, readRequest, requestOf } = await import('../server/signIn.js');
const { answerSignIn, readSignIn } = await import('../server/agent/signin.js');
const { askAboutClaim } = await import('../server/agent/link.js');
const { newSecret, requestFor } = await import('../src/lib/signInRequest.js');

const ann = { id: 'ann', email: 'ann@example.com' };
const bob = { id: 'bob', email: 'bob@example.com' };

function fakeStore() {
  const s = {
    rows: [],
    users: { ann: { ...ann }, bob: { ...bob } },
    find: async (code) => { const r = s.rows.find((x) => x.code === code); return r ? { ...r } : null; },
    replace: async (user, row) => { s.rows = [...s.rows.filter((r) => r.user_id !== user.id), { ...row, id: `${user.id}-${row.code}`, user_id: user.id }]; },
    countTry: async (row) => { const r = s.rows.find((x) => x.id === row.id); if (!r || r.tries !== row.tries) return false; r.tries += 1; return true; },
    take: async (row) => { const n = s.rows.length; s.rows = s.rows.filter((r) => r.id !== row.id); return s.rows.length < n; },
    getUser: async (id) => s.users[id] || null,
    token: async (user) => `token-${user.id}`,
  };
  return s;
}
const wrongFor = (digits) => (digits === '000000' ? '111111' : '000000');

test('browser and server agree on the request code, and it survives any message', async () => {
  const secret = newSecret();
  const request = await requestFor(secret);
  assert.equal(request, requestOf(secret));
  assert.equal(readRequest(`התחברות ל-Shelf: ${request}`), request);
  assert.equal(readRequest('login-please'), null);
  assert.equal(readRequest('SHELF-ABCD2345'), null);
});

test('the digits work once, in the browser that asked', async () => {
  const s = fakeStore();
  const secret = newSecret();
  const digits = await answerRequest({ request: requestOf(secret), user: ann, isNew: true }, s);
  assert.match(digits, /^\d{6}$/);
  assert.ok(!JSON.stringify(s.rows).includes(`"${digits}"`)); // kept only as a hash
  assert.equal((await finishSignIn({ secret: newSecret(), digits }, s)).status, 'expired'); // another browser
  assert.deepEqual(await finishSignIn({ secret, digits }, s), { status: 'ok', token_hash: 'token-ann', is_new: true });
  assert.equal((await finishSignIn({ secret, digits }, s)).status, 'expired');
});

test('a message alone signs nobody in, and guesses run out', async () => {
  const s = fakeStore();
  const secret = newSecret();
  const digits = await answerRequest({ request: requestOf(secret), user: ann }, s);
  for (let i = 0; i < 4; i++) assert.equal((await finishSignIn({ secret, digits: wrongFor(digits) }, s)).status, 'wrong');
  assert.equal((await finishSignIn({ secret, digits: wrongFor(digits) }, s)).status, 'expired');
  assert.equal((await finishSignIn({ secret, digits }, s)).status, 'expired');
});

test('guesses sent at the same moment count once each', async () => {
  const s = fakeStore();
  const secret = newSecret();
  const digits = await answerRequest({ request: requestOf(secret), user: ann }, s);
  const all = await Promise.all(Array.from({ length: 50 }, () => finishSignIn({ secret, digits }, s)));
  assert.equal(all.filter((r) => r.status === 'ok').length, 1);
});

test('expired digits, disabled accounts and odd input get nothing', async () => {
  const s = fakeStore();
  const secret = newSecret();
  let digits = await answerRequest({ request: requestOf(secret), user: ann }, s);
  s.rows[0].expires_at = new Date(Date.now() - 1000).toISOString();
  assert.equal((await finishSignIn({ secret, digits }, s)).status, 'expired');
  digits = await answerRequest({ request: requestOf(secret), user: ann }, s);
  s.users.ann.disabled = true;
  assert.equal((await finishSignIn({ secret, digits }, s)).status, 'expired');
  for (const bad of [{}, { secret: { a: 1 }, digits }, { secret, digits: '12' }, { secret: 'x', digits }]) {
    assert.equal((await finishSignIn(bad, s)).status, 'expired');
  }
});

test('another number cannot take over a request that was answered', async () => {
  const s = fakeStore();
  const request = requestOf(newSecret());
  await answerRequest({ request, user: ann }, s);
  assert.equal(await answerRequest({ request, user: bob }, s), null);
  assert.equal(s.rows[0].user_id, 'ann');
});

const deps = { answerRequest: async () => '123456', signInLink: async () => 'https://shelf.is/auth/link?token_hash=x' };

for (const lang of ['en', 'he', 'ar', 'es', 'fr', 'de', 'hi', 'pt', 'zh']) {
  test(`${lang}: what the button types is understood, and answered in that language`, async () => {
    const typed = lang === 'en' ? 'Sign in to Shelf' : (await import(`../src/i18n/${lang}.js`)).messages['Sign in to Shelf'];
    const { REPLIES } = await import('../server/agent/lang.js');
    const first = (en) => (REPLIES[lang]?.[en] ?? en).split('{')[0];

    const phone = readSignIn(typed);
    assert.equal(phone.request, null);
    const link = await answerSignIn({ user: ann, isNew: false, signIn: phone }, deps);
    assert.ok(link.startsWith(first("Here's your shelf on the web (the link signs you in, so don't share it): {url}")), link);
    assert.match(await answerSignIn({ user: ann, isNew: true, signIn: phone }, deps), /connect-whatsapp\?again=1/);

    const request = requestOf('a');
    const computer = readSignIn(`${typed}: ${request}`);
    assert.equal(computer.request, request);
    const code = await answerSignIn({ user: ann, isNew: false, signIn: computer }, deps);
    assert.ok(code.startsWith(first("Your Shelf code is {code}. Type it on the screen where you're signing in. It works for 10 minutes.")), code);
    assert.ok(code.includes(first("Whoever types this code gets into your account, so never give it to anyone, even someone who says they're from Shelf. Not signing in to shelf.is right now? Ignore this message.")), 'warns against sharing the code');
    assert.ok(code.includes('123456') && !code.includes('/auth/link'));
  });
}

test('a number that texted Dewey just before signing in still counts as new', async () => {
  const signIn = { request: null, words: 'Sign in to Shelf' };
  const user = (minutes, email = 'wa-1@phone.shelf.is') => ({ id: 'x', email, created_date: new Date(Date.now() - minutes * 60_000).toISOString() });
  const recent = await answerSignIn({ user: user(5), isNew: false, signIn }, deps);
  assert.match(recent, /connect-whatsapp\?again=1/);
  assert.doesNotMatch(recent, /I'm Dewey/); // he already said hello
  assert.doesNotMatch(await answerSignIn({ user: user(90), isNew: false, signIn }, deps), /connect-whatsapp/);
  assert.doesNotMatch(await answerSignIn({ user: user(5, 'ann@example.com'), isNew: false, signIn }, deps), /connect-whatsapp/);

  const asked = [];
  const computer = { ...deps, answerRequest: async ({ isNew }) => { asked.push(isNew); return '123456'; } };
  for (const minutes of [5, 90]) await answerSignIn({ user: user(minutes), isNew: false, signIn: { ...signIn, request: requestOf('a') } }, computer);
  assert.deepEqual(asked, [true, false]);
});

test('the invisible characters the site puts in Hebrew do not hide the message', () => {
  assert.deepEqual(readSignIn('התחברות ל-\u2060Shelf'), { request: null, words: 'התחברות ל-Shelf' });
});

test('ordinary messages are left to the conversation', () => {
  for (const text of ['link', 'hi dewey', 'anyone have Login?', '']) assert.equal(readSignIn(text), null);
});

test('a number typed on a web profile is asked about first, then told to send it again', async () => {
  const reply = await askAboutClaim({ from: 'whatsapp:+15550001111', text: 'Sign in to Shelf' }, bob, { holdNew: async () => {} });
  assert.match(reply, /Then send that again/);
});

test('a member who comes from the website is told how to sign in there, once a week, and nobody new is', async () => {
  const { handleMessage } = await import('../server/agent/conversation.js');
  const { SITE_GREETINGS } = await import('../src/lib/dewey.js');
  const DAY = 24 * 60 * 60 * 1000;
  let at = Date.parse('2026-12-28T09:00:00Z');
  for (const greeting of SITE_GREETINGS) {
    let state = {};
    const deps = {
      loadState: async () => state, saveState: async (_, s) => { state = s; }, now: () => new Date(at),
      signInLink: async () => 'https://shelf.is/auth/link?token_hash=x',
    };
    const send = async (text, isNew = false) => (await handleMessage({ user: { id: 'u', email: 'ann@example.com', full_name: 'Ann' }, text, isNew }, deps)).replies;
    const offer = (replies) => replies[0].match(/["”“]([^"”“]+)["”“][^"”“]*$/)?.[1];

    assert.equal(offer(await send(greeting, true)), undefined, `${greeting}: new`);
    const word = offer(await send(greeting));
    assert.ok(word, `${greeting}: member`);
    assert.match((await send(word))[0], /auth\/link/, `${greeting}: "${word}" gets the link`);
    at += DAY;
    assert.equal(offer(await send(greeting)), undefined, `${greeting}: again the next day`);
    at += 7 * DAY;
    assert.equal(offer(await send('hi')), undefined, 'typed by hand');
    assert.ok(offer(await send(greeting)), `${greeting}: a week later`);
  }
});
