// Exact ISBNs from a photo: decode the EAN-13 barcodes on the backs of books.
// A barcode carries the ISBN with a check digit, so a decode is either right or
// absent, unlike reading printed digits. Books whose barcode can't be decoded
// fall back to the vision model.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader';

// Load the decoder from node_modules; by default it would fetch it from a CDN.
let ready = null;
function prepare() {
  ready ||= (async () => {
    const wasmBinary = readFileSync(createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm'));
    await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
  })();
  return ready;
}

// Bookland EAN-13: ISBNs start 978 or 979.
const isIsbn = (t) => /^97[89]\d{10}$/.test(t);

async function decode(img, formats = ['EAN13'], more = {}) {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const results = await readBarcodes(
    { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height, colorSpace: 'srgb' },
    { formats, maxNumberOfSymbols: 40, tryHarder: true, ...more },
  );
  return { results, info };
}

const corners = (p) => [[p.topLeft.x, p.topRight.x, p.bottomLeft.x, p.bottomRight.x], [p.topLeft.y, p.topRight.y, p.bottomLeft.y, p.bottomRight.y]];

// image: { data: Uint8Array | base64, mediaType } -> [{ isbn, box: [l, t, r, b] fractions }]
export async function findIsbnBarcodes(image) {
  await prepare();
  const input = typeof image.data === 'string' ? Buffer.from(image.data, 'base64') : Buffer.from(image.data);
  const base = sharp(input).rotate();
  const { width: W, height: H } = await sharp(await base.clone().toBuffer()).metadata();
  const found = new Map();
  const keep = (text, box) => { if (isIsbn(text) && !found.has(text)) found.set(text, { isbn: text, box }); };

  // 1. The whole photo.
  const whole = await decode(base.clone());
  for (const r of whole.results) {
    const [xs, ys] = corners(r.position);
    keep(r.text, [Math.min(...xs) / W, Math.min(...ys) / H, Math.max(...xs) / W, Math.max(...ys) / H]);
  }

  // 2. Overlapping tiles, enlarged: barcodes on a photo of six books are small, and
  //    chat apps shrink photos, so each barcode may be only a few pixels per bar.
  const grid = 3;
  const tw = Math.ceil(W / grid * 1.5), th = Math.ceil(H / grid * 1.5);
  // Enlarge so each tile is about as detailed as a full-resolution phone photo.
  const scale = Math.min(3, Math.max(1, 5600 / Math.max(W, H)));
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const left = Math.max(0, Math.min(W - tw, Math.round(gx * W / grid - tw / 6)));
      const top = Math.max(0, Math.min(H - th, Math.round(gy * H / grid - th / 6)));
      const w = Math.min(tw, W - left), h = Math.min(th, H - top);
      let tile = base.clone().extract({ left, top, width: w, height: h });
      if (scale > 1) tile = tile.resize(Math.round(w * scale), null, { kernel: 'lanczos3' });
      const { results } = await decode(tile);
      for (const r of results) {
        const [xs, ys] = corners(r.position);
        keep(r.text, [(left + Math.min(...xs) / scale) / W, (top + Math.min(...ys) / scale) / H, (left + Math.max(...xs) / scale) / W, (top + Math.max(...ys) / scale) / H]);
      }
    }
  }
  if (!found.size) for (const c of await inUnevenLight(base)) found.set(c.isbn, c);
  return [...found.values()];
}

// 3. A shadow across the barcode: its bars in the sun can be as light as the paper in the shade.
//    What's lighter or darker than its surroundings stays when the light itself is taken out. This
//    can also misread a bar, so only a number that comes out twice, in two ways, counts.
async function inUnevenLight(base) {
  const { data: grey, info: { width: w, height: h } } = await base.clone().flatten({ background: '#fff' }).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .greyscale().toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: w, height: h, channels: 1 } };
  const reads = await Promise.all([0.02, 0.034].map(async (part) => {
    const light = await sharp(grey, raw).blur(Math.max(2, Math.min(w, h) * part)).toColourspace('b-w').raw().toBuffer();
    const flat = Buffer.alloc(grey.length);
    for (let i = 0; i < grey.length; i++) flat[i] = Math.max(0, Math.min(255, 128 + (grey[i] - light[i]) * 2));
    return (await decode(sharp(flat, raw), ['EAN13'], { binarizer: 'FixedThreshold' })).results.filter((r) => isIsbn(r.text));
  }));
  return reads[0].filter((r, i, all) => all.findIndex((x) => x.text === r.text) === i && reads[1].some((x) => x.text === r.text)).map((r) => {
    const [xs, ys] = corners(r.position);
    return { isbn: r.text, box: [Math.min(...xs) / w, Math.min(...ys) / h, Math.max(...xs) / w, Math.max(...ys) / h] };
  });
}

// The text of every QR code in a photo (the sticker in a book, street.js). Stickers fill a good part
// of the photo, so the whole of it is enough, once more enlarged for one that chat apps shrank.
export async function findQrCodes(image) {
  await prepare();
  const base = sharp(typeof image.data === 'string' ? Buffer.from(image.data, 'base64') : Buffer.from(image.data)).rotate();
  const { info } = await base.clone().toBuffer({ resolveWithObject: true });
  for (const width of [null, info.width < 2000 ? info.width * 2 : 0]) {
    if (width === 0) break;
    const { results } = await decode(width ? base.clone().resize(width, null, { kernel: 'lanczos3' }) : base.clone(), ['QRCode']);
    if (results.length) return [...new Set(results.map((r) => r.text))];
  }
  return [];
}
