// Photos, new bookcases and "it's gone": what the AI decides, what waits for an admin, and undo.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookcaseList } from '../lib/bookcaseList.js';
import { allBookcases, findBookcase } from '../server/shared/bookcases.js';
import { decide, forgetReporter, judge, nearest, spotOf, sweepReports } from '../server/shared/bookcaseReports.js';
import { answerToBookcase, askAbout } from '../server/agent/bookcaseAsk.js';
import sharp from 'sharp';
import { blurFaces, lookAtPhoto } from '../server/agent/bookcaseLook.js';

let tables; let files; let api; let storage;
const match = (r, q = {}) => Object.entries(q).every(([k, v]) => (v?.$in ? v.$in.includes(r[k]) : (r[k] ?? null) === v));
const table = (name) => ({
  filter: async (q, sort) => { const rows = tables[name].filter((r) => match(r, q)); return sort?.startsWith('-') ? rows.reverse() : rows; },
  list: async () => [...tables[name]],
  create: async (r) => { const row = { id: `r${tables[name].length}`, status: 'waiting', ...r }; tables[name].push(row); return row; },
  update: async (id, x) => Object.assign(tables[name].find((r) => r.id === id), x),
  delete: async (id) => { tables[name] = tables[name].filter((r) => r.id !== id); },
});
const OSM = bookcaseList.find((b) => !b.gone);
const FINE = { bookcase: 'yes', clear: true, faces_left: false, family_friendly: true, copied: false, same: 'unsure', words_ok: true };
beforeEach(() => {
  tables = { Bookcase: [{ id: 's1', address: 'Herzl 1', city: 'Haifa', lat: 32.8, lng: 35, gone: false }], BookcaseReport: [], WhatsappAlert: [], DeweyEvent: [] };
  files = { bookcases: new Map(), covers: new Map() };
  api = { asServiceRole: { entities: Object.fromEntries(Object.keys(tables).map((n) => [n, table(n)])) } };
  storage = { from: (b) => ({
    upload: async (p, f) => { files[b].set(p, f); return {}; },
    download: async (p) => (files[b].has(p) ? { data: new Blob([files[b].get(p)]) } : { error: { message: 'not found' } }),
    remove: async (ps) => { ps.forEach((p) => files[b].delete(p)); return {}; },
    getPublicUrl: (p) => ({ data: { publicUrl: `https://x/${b}/${p}` } }),
  }) };
});
const E = () => api.asServiceRole.entities;
const report = async (r) => {
  if (r.photo_path) files.bookcases.set(r.photo_path, 'jpeg');
  return E().BookcaseReport.create({ reporter_email: 'dana@example.com', ...r });
};
const settle = (r, answer, by = 'ai') => decide(E(), storage, r.id, answer, by);

test('the AI decides what is clear, and leaves the rest to an admin', () => {
  assert.deepEqual(judge(FINE, 40), { status: 'approved', why: '' });
  for (const [look, meters, status, why] of [
    [{ bookcase: 'no' }, 0, 'declined', 'not_bookcase'], [{ clear: false }, 0, 'declined', 'unclear'], [{ faces_left: true }, 0, 'waiting', 'faces'], [{ family_friendly: false }, 0, 'declined', 'unsuitable'],
    [{ bookcase: 'unsure' }, 0, 'waiting', 'unsure'], [{ copied: true }, 0, 'waiting', 'copied'], [{ words_ok: false }, 0, 'waiting', 'words'],
    [{ same: 'no' }, 10, 'waiting', 'another'], [{}, null, 'waiting', 'no_location'], [{}, 5000, 'waiting', 'far'],
  ]) assert.deepEqual(judge({ ...FINE, ...look }, meters), { status, why });
  assert.equal(judge(null, 0).status, 'waiting');
  assert.equal(judge({ ...FINE, same: 'yes' }, null).status, 'approved'); // a sign or the earlier photo confirms it
});

test('a model that fails leaves the photo to an admin', async () => {
  const quiet = console.error; console.error = () => {};
  const jpeg = await picture();
  const { look, jpeg: same } = await lookAtPhoto(jpeg, { llm: async () => { throw new Error('down'); } });
  assert.equal(look, null);
  assert.equal(same, jpeg);
  assert.equal((await blurFaces(jpeg, { llm: async () => { throw new Error('down'); } })).faces_left, true);
  console.error = quiet;
});

// Black and white stripes, so what's blurred is no longer either.
const picture = () => sharp(Buffer.from(Array.from({ length: 200 * 200 }, (_, i) => (((i % 200) >> 2) % 2 ? 255 : 0))), { raw: { width: 200, height: 200, channels: 1 } }).jpeg({ quality: 95 }).toBuffer();
const contrast = async (jpeg, left, top) => (await sharp(await sharp(jpeg).extract({ left, top, width: 24, height: 24 }).toBuffer()).stats()).channels[0].stdev;

test('faces are blurred until a second look finds none, and only there', async () => {
  const rounds = [[{ box: [0.4, 0.4, 0.6, 0.6] }], [{ box: [0.1, 0.1, 0.2, 0.2] }], []];
  const { jpeg, faces_left } = await blurFaces(await picture(), { llm: async () => ({ faces: rounds.shift() }) });
  assert.equal(faces_left, false);
  assert.equal(rounds.length, 0);
  assert.ok(await contrast(jpeg, 88, 88) < 15);
  assert.ok(await contrast(jpeg, 18, 18) < 15);
  assert.ok(await contrast(jpeg, 160, 160) > 80);
});

test('when it keeps finding faces, or can\'t say where, an admin looks', async () => {
  assert.equal((await blurFaces(await picture(), { llm: async () => ({ faces: [{ box: [0, 0, 0.1, 0.1] }] }) })).faces_left, true);
  assert.equal((await blurFaces(await picture(), { llm: async () => ({ faces: [{ box: [] }] }) })).faces_left, true);
});

test('spots: anywhere in the world, but only real ones', () => {
  assert.deepEqual(spotOf({ lat: 40.73, lng: -73.99, x: 1 }), { lat: 40.73, lng: -73.99 });
  for (const bad of [null, {}, { lat: '40', lng: 1 }, { lat: 0, lng: 0 }, { lat: 91, lng: 1 }, { lat: NaN, lng: 1 }]) assert.equal(spotOf(bad), null);
});

test('a photo goes on the map, a newer one replaces it, and undoing brings the right one back', async () => {
  for (const id of ['s1', OSM.id]) {
    const one = await report({ kind: 'photo', bookcase_id: id, photo_path: `${id}/1.jpg` });
    const two = await report({ kind: 'photo', bookcase_id: id, photo_path: `${id}/2.jpg` });
    assert.equal(await settle(one, 'approved'), 'approved');
    assert.equal(await settle(one, 'approved'), 'same');
    await settle(two, 'approved');
    const now = async () => (await findBookcase(api, id)).photo;
    assert.match(await now(), /2\.jpg$/);
    await settle(two, 'declined', 'admin');
    assert.match(await now(), /1\.jpg$/);
    assert.deepEqual([...files.covers.keys()], [`bookcases/${id}/1.jpg`]);
    await settle(two, 'approved', 'admin');
    await settle(one, 'declined', 'admin'); // the newer one stays
    assert.match(await now(), /2\.jpg$/);
    await settle(two, 'declined', 'admin'); // and the older one was taken down, so it doesn't come back
    assert.equal(await now(), OSM.id === id ? OSM.photo : undefined);
    files.covers.clear();
  }
});

test('a new one goes on the map, and undoing marks it gone but keeps its id', async () => {
  const r = await report({ kind: 'new', bookcase_id: 'bnew', place: { address: 'Bleecker St', city: 'New York', lat: 40.73, lng: -73.99 }, photo_path: 'bnew/1.jpg' });
  assert.equal(await findBookcase(api, 'bnew'), null);
  await settle(r, 'approved');
  const on = (await allBookcases(api)).find((b) => b.id === 'bnew');
  assert.deepEqual([on.city, on.lat, /1\.jpg$/.test(on.photo)], ['New York', 40.73, true]);
  await settle(r, 'declined', 'admin');
  assert.ok(!(await allBookcases(api)).some((b) => b.id === 'bnew'));
  assert.equal((await findBookcase(api, 'bnew')).gone, true);
  await settle(r, 'approved', 'admin');
  assert.equal((await findBookcase(api, 'bnew')).gone, false);
});

test('one that is gone comes off, also from OpenStreetMap\'s list, and can be put back', async () => {
  const [a, b] = [await report({ kind: 'gone', bookcase_id: OSM.id, reason: 'gone' }), await report({ kind: 'gone', bookcase_id: OSM.id, reason: 'gone: really' })];
  await settle(a, 'approved', 'admin');
  assert.equal(b.status, 'approved'); // the same question isn't asked twice
  assert.ok(!(await allBookcases(api)).some((x) => x.id === OSM.id));
  await settle(a, 'declined', 'admin');
  const back = (await allBookcases(api)).find((x) => x.id === OSM.id);
  assert.equal(back.address || back.name || back.city, OSM.address || OSM.name || OSM.city);
});

test('an admin answers Dewey with a tap or a yes typed right after it, nobody else can', async () => {
  const admin = { role: 'admin', id: 'a1', email: 'admin@example.com' };
  const r = await report({ kind: 'gone', bookcase_id: 's1', reason: 'gone: The city took it', verdict: { advice: 'remove' } });
  const say = (user, text, payload) => answerToBookcase(user, 'en', text, payload, E(), storage);
  assert.match(askAbout(r, tables.Bookcase[0], 'en'), /"Herzl 1, Haifa".*"The city took it"\. I think they're right\. Remove it\?$/);
  assert.match(askAbout(r, tables.Bookcase[0], 'he'), /להוריד אותה\?$/);
  assert.equal(await say(admin, 'yes'), null); // nothing was asked
  assert.equal(await say({ ...admin, role: 'user' }, '', `bookcase:yes:${r.id}`), null);
  tables.WhatsappAlert.push({ id: `bookcase_ask:${r.id}:a1`, user_email: admin.email, kind: 'bookcase_ask', created_date: '2026-12-29T10:00:00Z' });
  assert.equal(await say(admin, 'what books are there?'), null);
  assert.match(await say(admin, 'Yes'), /off the map/);
  assert.deepEqual([r.status, r.decided_by, tables.Bookcase[0].gone], ['approved', 'a1', true]);
  assert.match(await say(admin, '', `bookcase:no:${r.id}`), /already decided/);
  assert.match(await say(admin, '', 'bookcase:no:nope'), /can't find/);
});

test('declined photos go after a month, and what someone sent goes with their account', async () => {
  const old = await report({ kind: 'photo', bookcase_id: 's1', photo_path: 's1/old.jpg', status: 'declined', decided_at: '2026-10-01T00:00:00Z' });
  await report({ kind: 'photo', bookcase_id: 's1', photo_path: 's1/new.jpg', status: 'declined', decided_at: '2026-12-20T00:00:00Z' });
  await sweepReports(E(), storage, Date.parse('2026-12-29T00:00:00Z'));
  assert.deepEqual([[...files.bookcases.keys()], old.photo_path], [['s1/new.jpg'], null]);
  await forgetReporter(E(), storage, 'dana@example.com');
  assert.deepEqual([files.bookcases.size, tables.BookcaseReport.length], [0, 0]);
});

test('the nearest one, to notice one that is on the map already', () => {
  assert.equal(nearest(tables.Bookcase, { lat: 32.8001, lng: 35 }).b.id, 's1');
  assert.equal(nearest([], { lat: 1, lng: 1 }), null);
});
