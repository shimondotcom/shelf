import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { findCover, frontCover } = await import('../server/agent/covers.js');

// A tilted book on a brown table: a blue cover with a red corner at its top left.
const W = 1200, H = 1600;
const CORNERS = [[300, 250], [900, 330], [860, 1330], [240, 1200]];
const photo = () => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#7a4a20"/><polygon points="${CORNERS.join(' ')}" fill="#2040c0"/><polygon points="300,250 480,274 290,520" fill="#d02020"/></svg>`)).jpeg({ quality: 95 }).toBuffer();
const seen = (corners, more = {}) => ({ shows: 'front', person: false, blocked: false, corners, ...more });
const fractions = (q) => q.map(([x, y]) => [x / W, y / H]);
// What the close-up, 8% wider all around, should show.
const inside = 0.08 / 1.16;
const EXACT = [[inside, inside], [1 - inside, inside], [1 - inside, 1 - inside], [inside, 1 - inside]];
const model = (...answers) => { const llm = async () => { llm.calls++; return answers.shift(); }; llm.calls = 0; return llm; };

test('cuts out only the front cover, straight and the right way up', async () => {
  const jpeg = await frontCover(await photo(), { llm: model(seen(fractions(CORNERS)), seen(EXACT)) });
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  assert.ok(info.height === 800 && info.width > 400 && info.width < 560, `${info.width}x${info.height}`);
  const at = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  const blue = ([r, , b]) => b > 150 && r < 80;
  const red = ([r, , b]) => r > 150 && b < 80;
  const [w, h] = [info.width - 6, info.height - 6];
  assert.ok(red(at(6, 6)), 'top left');
  for (const [x, y] of [[w, 6], [w, h], [6, h], [w / 2 | 0, h], [w, h / 2 | 0]]) assert.ok(blue(at(x, y)), `${x},${y}: ${at(x, y)}`);
});

test('rough corners are put right by the closer look', async () => {
  const rough = CORNERS.map(([x, y], i) => [x + (i === 0 || i === 3 ? -25 : 25), y + (i < 2 ? -25 : 25)]);
  const llm = model(seen(fractions(rough)), seen(EXACT));
  assert.ok(await frontCover(await photo(), { llm }));
  assert.equal(llm.calls, 2);
});

test('no cover from a back, several books, a person, a hidden cover or odd corners', async () => {
  const jpeg = await photo();
  const good = fractions(CORNERS);
  for (const answer of [
    seen([], { shows: 'back' }), seen(good, { shows: 'several' }), seen(good, { shows: 'other' }), seen(good, { person: true }), seen(good, { blocked: true }),
    seen([]), seen([good[0], good[2], good[1], good[3]]), seen([[0.4, 0.4], [0.45, 0.4], [0.45, 0.45], [0.4, 0.45]]), null,
  ]) assert.equal(await frontCover(jpeg, { llm: model(answer) }), null, JSON.stringify(answer));
  assert.equal(await frontCover(jpeg, { llm: model(seen(good), seen([], { shows: 'other' })) }), null, 'the closer look disagrees');
});

test("another edition's cover needs the same title and author", async () => {
  const cover = (matches, book = { title: 'Dreams', author: 'Rabbi Ana Levi' }) => findCover({}, book, async () => [matches.length ? { found: true, ...matches[0], matches } : { found: false }]);
  assert.equal(await cover([{ title: 'Dreams', author: 'Bo Stone', cover_image: 'https://x/no.jpg' }]), '');
  assert.equal(await cover([{ title: 'Dreams', author: 'Bo Stone', cover_image: 'https://x/no.jpg' }, { title: 'Dreams: a guide', author: 'Levi, Ana', cover_image: 'https://x/yes.jpg' }]), 'https://x/yes.jpg');
  assert.equal(await cover([{ title: 'Dreams', author: 'Ana Levi', cover_image: '' }]), '');
  assert.equal(await cover([{ title: 'Dreams', author: 'Ana Levi', cover_image: 'https://x/a.jpg' }], { title: 'Dreams', author: '' }), '', 'a title alone is not enough');
  assert.equal(await cover([]), '');
});
