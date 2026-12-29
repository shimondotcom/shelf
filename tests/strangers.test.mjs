// What Dewey says to people who don't know anyone on Shelf, or ask about public groups
// (server/agent/strangers.js). Books are shared only with friends and in private groups.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
await import('../server/client.js');
const { inviteNudge, readCommand } = await import('../server/agent/invite.js');
const { KNOWS_NOBODY } = await import('../server/agent/strangers.js');
const { handleMessage } = await import('../server/agent/conversation.js');

const JLM = { lat: 31.77, lng: 35.21 };
function chat({ intent = 'other', place = JLM, lang = 'en', fails = false } = {}) {
  let state = { lang, updated_at: new Date().toISOString() };
  const deps = {
    joinByCode: async () => ({ kind: 'invalid' }), people: async () => ({ friends: [], groups: [] }), friendInvite: async () => ({}),
    myPlace: async () => place,
    street: { all: async () => [{ id: 's1', ...JLM }, { id: 's2', lat: 31.78, lng: 35.21 }, { id: 's3', lat: 32.08, lng: 34.78 }] },
    classify: async () => { if (fails) throw new Error('down'); return { intent, title: '', place: '', group_name: '' }; },
    loadState: async () => state, saveState: async (_u, s) => { state = s; },
  };
  return { deps, state: () => state, say: async (text) => (await handleMessage({ user: { id: 'u', email: 'u@x.com', full_name: 'Dana', locale: lang }, text }, deps)).replies };
}

test('"I don\'t know anyone": what they can do instead, even when the model fails', async () => {
  const c = chat({ fails: true });
  const replies = await c.say('What friends??? I don’t know anyone!');
  assert.equal(replies.length, 1);
  assert.match(replies[0], /friends and in private groups[^]*"start a group for"[^]*2 street bookcases near you/);
  assert.equal(await inviteNudge({ lang: 'en' }, c.deps, c.state()), null); // and no "invite your friends" later
});

test('readers nearby: the same, also in Hebrew and without knowing where they are', async () => {
  assert.match((await chat().say('readers near me'))[0], /can't introduce you[^]*2 street bookcases/);
  assert.match((await chat({ intent: 'find_readers', place: null }).say('Can you connect me to people in my area?'))[0], /can't introduce you[^]*There are also street bookcases, where/);
  assert.match((await chat({ lang: 'he' }).say('קוראים לידי'))[0], /קבוצות פרטיות[^]*"לפתוח קבוצה בשם"/);
});

test('there are no public groups to find, and none can be made', async () => {
  for (const said of ['what groups are there?', 'make my group public', 'make Book Club public', 'can people find my group?']) {
    assert.match((await chat({ intent: 'public_groups' }).say(said))[0], /^Every group on Shelf is private/, said);
  }
});

test('reading what they write', () => {
  for (const t of ["I don't know anyone here", 'But I don’t know anyone who is using shelf', "I don't know anyone, I just moved", 'אני לא מכיר כאן אף אחד']) assert.ok(KNOWS_NOBODY.test(t), t);
  for (const t of ["I don't know anyone's address", "I don't know anything about it", 'I know someone here']) assert.ok(!KNOWS_NOBODY.test(t), t);
  assert.equal(readCommand('readers near me').type, 'readers');
  assert.equal(readCommand('start a group for Book Club').type, 'start_group');
  assert.equal(readCommand('groups').type, 'people');
});
