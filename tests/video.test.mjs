// The link to the video of how Shelf works: who is sent it, and the count of how often it's opened.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.TWILIO_ACCOUNT_SID = 'AC1';
process.env.TWILIO_AUTH_TOKEN = 't';

const { countOpened, owedVideo } = await import('../server/shared/video.js');
const { WATCH } = await import('../src/lib/watch.js');
const { handlers } = await import('../server/registry.js');
const { TEMPLATES, templateName } = await import('../server/shared/whatsappTemplates.js');

const NOON = new Date('2026-12-29T10:00:00Z'); // a Tuesday, noon in Israel
let tables, sent, contents;
const value = (row, k) => (k.startsWith('extra->>') ? row.extra?.[k.slice(8)] : row[k]);
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input?.url || input));
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'content.twilio.com') return json({ contents });
  if (url.host === 'api.twilio.com') { sent.push(Object.fromEntries(new URLSearchParams(init.body))); return json({ sid: 'SM1' }, 201); }
  const rows = (tables[url.pathname.split('/').pop()] ||= []);
  const hits = rows.filter((r) => [...url.searchParams].every(([k, v]) => {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) return true;
    const have = value(r, k);
    if (v === 'not.is.null') return have != null;
    if (v.startsWith('eq.')) return String(have ?? '') === v.slice(3);
    if (v.startsWith('in.')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(have);
    return true;
  }));
  const body = init.body ? JSON.parse(init.body) : null;
  const one = String(new Headers(init.headers).get('accept')).includes('vnd.pgrst.object');
  const reply = (list) => (one ? (list[0] ? json(list[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(list));
  if (init.method === 'POST') {
    const made = [body].flat();
    if (made.some((m) => m.id && rows.some((r) => r.id === m.id))) return json({ message: 'duplicate key value' }, 409);
    rows.push(...made); return reply(made);
  }
  if (init.method === 'PATCH') { hits.forEach((r) => Object.assign(r, body)); return reply(hits); }
  if (init.method === 'DELETE') { tables[url.pathname.split('/').pop()] = rows.filter((r) => !hits.includes(r)); return reply(hits); }
  return reply(hits);
};

const person = (id, phone, wrote, more = {}, email = `${phone.slice(1)}@phone.shelf.is`) => {
  tables.users.push({ id, email, phone_number: phone, extra: { video_due: NOON.toISOString(), ...more } });
  tables.whatsapp_links.push({ id, user_id: id, phone });
  tables.whatsapp_contacts.push({ id, address: `whatsapp:${phone}`, sender: 'whatsapp:+12165009420', user_email: email, last_inbound_at: wrote });
  return email;
};
const hoursAgo = (h) => new Date(NOON.getTime() - h * 3600000).toISOString();
const run = async (at = NOON) => {
  const RealDate = Date;
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [at.getTime()])); } static now() { return at.getTime(); } };
  try { return await (await handlers.sendVideoLink(new Request('https://x', { method: 'POST' }))).json(); } finally { globalThis.Date = RealDate; }
};

beforeEach(() => {
  tables = { users: [], whatsapp_links: [], whatsapp_contacts: [], whatsapp_alerts: [], books: [], usage_events: [], libraries: [] };
  sent = [];
  contents = [{ friendly_name: templateName('how_it_works', 'en'), sid: 'HX1', approval_requests: { status: 'approved', category: 'MARKETING' } }];
});

test('sent once: plain words within 24 hours, the template later, and never to those who have books', async () => {
  person('a', '+972541111111', hoursAgo(2));
  person('b', '+972542222222', hoursAgo(50));
  const has = person('c', '+972543333333', hoursAgo(2));
  tables.books.push({ id: 'b1', owner_email: has });
  person('d', '+972544444444', hoursAgo(2), { alert_channel: 'email' }, 'd@example.com');
  person('e', '+972545555555', hoursAgo(2));
  tables.whatsapp_contacts.at(-1).stopped_at = hoursAgo(1);
  assert.deepEqual(await run(), { sent: 2 });
  assert.equal(sent[0].Body, 'When you joined, I forgot to show you how Shelf works. Watch our 1-minute video: https://shelf.is/watch/en');
  assert.equal(sent[1].ContentSid, 'HX1');
  assert.deepEqual(await run(), { sent: 0 });
  assert.equal(sent.length, 2);
});

test('a US number waits until they write, and nobody is written to at night or on Shabbat', async () => {
  person('a', '+12125551234', hoursAgo(50));
  assert.deepEqual(await run(), { sent: 0 });
  tables.whatsapp_contacts[0].last_inbound_at = hoursAgo(1);
  assert.deepEqual(await run(new Date('2026-12-29T00:30:00Z')), { sent: 0 }); // the middle of the night
  assert.deepEqual(await run(new Date('2027-01-02T10:00:00Z')), { sent: 0 }); // Shabbat
  assert.deepEqual(await run(new Date('2026-12-29T18:00:00Z')), { sent: 1 });
  assert.equal(TEMPLATES.how_it_works.samples.length, 0);
});

test('opening it is counted by the day, without saying who', async () => {
  const rows = [];
  const entities = { UsageEvent: { filter: async ({ id }) => rows.filter((r) => r.id === id), create: async (r) => rows.push(r), update: async (id, d) => Object.assign(rows.find((r) => r.id === id), d) } };
  for (const day of ['2026-12-29', '2026-12-29', '2026-12-30']) await countOpened(entities, new Date(`${day}T10:00:00Z`));
  assert.deepEqual(rows.map((r) => [r.id, r.count, r.user_email]), [['video_opened:2026-12-29', 2, ''], ['video_opened:2026-12-30', 1, '']]);
  assert.deepEqual(await owedVideo({ User: { filter: async () => [] } }), []);
});

test('every language of the site has a page for the video', () => {
  const codes = [...readFileSync(new URL('../src/i18n/index.jsx', import.meta.url), 'utf8').matchAll(/\{ code: "(\w+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(Object.keys(WATCH).sort(), codes);
  const { rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual(rewrites.find((r) => r.source.startsWith('/watch')).source.match(/\((.*)\)/)[1].split('|').sort(), codes);
});
