import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.RESEND_API_KEY ||= 'test';

// Stand-in for Supabase and Resend: the bearer token names the caller's role.
const emails = [];
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input.url || input);
  if (url.includes('api.resend.com')) { emails.push(init.body); return json({ id: 'x' }); }
  if (url.includes('/auth/v1/user')) {
    const token = new Headers(init.headers).get('authorization').replace('Bearer ', '');
    return json({ id: token, email: `${token}@example.com` });
  }
  if (url.includes('/rest/v1/users') && url.includes('example.com')) {
    const role = decodeURIComponent(url).includes('admin@example.com') ? 'admin' : 'user';
    return json([{ id: role, email: `${role}@example.com`, role }]);
  }
  if (url.includes('/rest/v1/users') && /[?&]id=eq\.admin\b/.test(url)) return json([{ id: 'admin', email: 'admin@example.com', role: 'admin' }]);
  return json([]);
};

const { POST } = await import('../api/fn/[name].js');
const call = (name, token, body = {}) => POST(new Request(`https://shelf.test/api/fn/${name}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
  body: JSON.stringify(body),
}));

test('the community update runs for an admin only', async () => {
  assert.equal((await call('sendWeeklyCommunityUpdate')).status, 403);
  assert.equal((await call('sendWeeklyCommunityUpdate', 'user')).status, 403);
  assert.equal((await call('sendWeeklyCommunityUpdate', 'admin')).status, 200);
});

test('templated emails cannot be sent from a browser, even by an admin', async () => {
  const body = { template_key: 'friends_reminder', to: 'someone@example.com' };
  for (const token of [null, 'user', 'admin']) {
    assert.equal((await call('sendTemplatedEmail', token, body)).status, 404);
  }
  assert.equal(emails.length, 0);
});

test('the page for testing Dewey is for admins only', async () => {
  const sim = await import('../api/agent/sim.js');
  const request = (method, token) => new Request('https://shelf.test/api/agent/sim', {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    ...(method === 'POST' && { body: JSON.stringify({ reset: true }) }),
  });
  for (const method of ['GET', 'POST']) {
    assert.equal((await sim[method](request(method))).status, 401);
    assert.equal((await sim[method](request(method, 'user'))).status, 403);
    assert.equal((await sim[method](request(method, 'admin'))).status, 200);
  }
});
