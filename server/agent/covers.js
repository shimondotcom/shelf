// A cover for a book the catalogue has no picture of: another edition's cover, found by
// title and author, or else the front cover cut out of the photo someone sent. Only the
// cover itself is kept, straightened, without the table, hands or room around it. A photo
// of a back, of several books or of a person gives none.
import sharp from 'sharp';
import { invokeLLM } from '../llm.js';
import { titlesAgree } from './conversation.js';

const words = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

// A cover from another record of the same book, or ''. The author must agree: many books
// share a title. lookup(queries, user) as in conversation.js. isBlank: see blankCover.ts.
export async function findCover(user, { title, author }, lookup, isBlank = async () => false) {
  const name = words(author);
  if (!title || !name.length) return '';
  const [r] = await lookup([{ title, author }], user);
  const found = r?.found ? [r, ...(r.matches || [])] : [];
  const covers = found.filter((b) => b.cover_image && titlesAgree(title, b.title) && words(b.author).includes(name.at(-1))).map((b) => b.cover_image);
  for (const url of new Set(covers)) if (!await isBlank(url)) return url;
  return '';
}

const PROMPT = `This photo should show one book. Find its front cover, so it can be cut out exactly.

Return:
- shows: "front" if the front cover of exactly one closed book is the subject and can be seen whole; "back" for a back cover (blurb, barcode); "several" if more than one book is in view; "other" for anything else: a spine, open pages, a screen, or no book.
- person: true if a real person's face, or most of their body, is in the photo. A hand holding the book is fine, and so are shoes, feet or legs beside it and people printed on the cover: only the cover is kept.
- blocked: true if fingers, glare or an object hide a noticeable part of the cover, or if part of it is outside the photo.
- corners: the four corners of the front cover itself, as printed: top left, top right, bottom right, bottom left. "Top" is the top of the book when you read its title, even if the photo is turned. Each is [x, y] as fractions of the image's width and height, as exact as you can. Leave out the spine and the page edges. Use [] unless shows is "front".`;

const SCHEMA = {
  type: 'object',
  properties: {
    shows: { type: 'string', enum: ['front', 'back', 'several', 'other'] },
    person: { type: 'boolean' },
    blocked: { type: 'boolean' },
    corners: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
  },
  required: ['shows', 'person', 'blocked', 'corners'],
};

const side = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Four corners in pixels that could be a book's cover: in order, not too small, book-shaped.
function readCorners(corners, W, H) {
  if (corners?.length !== 4 || !corners.every((c) => c?.length === 2 && c.every((v) => v >= -0.02 && v <= 1.02))) return null;
  const q = corners.map(([x, y]) => [x * W, y * H]);
  const turns = q.map((p, i) => {
    const [a, b] = [q[(i + 1) % 4], q[(i + 2) % 4]];
    return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]);
  });
  if (!turns.every((t) => t > 0)) return null;
  const width = (side(q[0], q[1]) + side(q[3], q[2])) / 2;
  const height = (side(q[0], q[3]) + side(q[1], q[2])) / 2;
  const shape = width / height;
  return shape > 0.4 && shape < 1.7 && width * height > 0.04 * W * H && Math.min(width, height) > 120 ? q : null;
}

// The projection that takes the unit square's corners to the four given ones.
function projection(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  const [a, b, d, e] = [x1 - x0 + g * x1, x3 - x0 + h * x3, y1 - y0 + g * y1, y3 - y0 + h * y3];
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w];
  };
}

// Cuts out the area between the corners as a straight picture. `margin` is how much to add
// around it (or trim, when negative), as a share of its size.
async function straighten({ data, info }, q, margin, longest) {
  const at = projection(q);
  const { width: W, height: H, channels: C } = info;
  const shape = (side(q[0], q[1]) + side(q[3], q[2])) / (side(q[0], q[3]) + side(q[1], q[2]));
  const w = Math.round(shape < 1 ? longest * shape : longest);
  const h = Math.round(shape < 1 ? longest : longest / shape);
  const out = Buffer.alloc(w * h * 3);
  const span = 1 + 2 * margin;
  const clamp = (n, max) => Math.min(max, Math.max(0, n));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = at(((x + 0.5) / w) * span - margin, ((y + 0.5) / h) * span - margin);
      const px = clamp(p[0] - 0.5, W - 1.001), py = clamp(p[1] - 0.5, H - 1.001);
      const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
      const i = (iy * W + ix) * C;
      for (let c = 0; c < 3; c++) {
        out[(y * w + x) * 3 + c] = Math.round(
          (data[i + c] * (1 - fx) + data[i + C + c] * fx) * (1 - fy)
          + (data[i + W * C + c] * (1 - fx) + data[i + (W + 1) * C + c] * fx) * fy);
      }
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

const MARGIN = 0.08;
const TRIM = 0.008; // cuts off slivers of table along the edges

// The front cover in this photo as a small upright JPEG, or null. `jpeg` is the full-size
// photo from identifyBooks. The model looks twice: at the photo, then closely at the
// straightened cover, which corrects the edges and makes sure it really is one.
export async function frontCover(jpeg, { llm = invokeLLM } = {}) {
  const photo = await sharp(jpeg).resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = photo.info;
  const look = async (picture) => {
    const data = await picture.resize(1568, 1568, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
    const r = await llm({ prompt: PROMPT, images: [{ data, mediaType: 'image/jpeg' }], response_json_schema: SCHEMA });
    return r?.shows === 'front' && !r.person && !r.blocked ? r.corners : null;
  };

  const rough = readCorners(await look(sharp(photo.data, { raw: photo.info })), W, H);
  if (!rough) return null;
  const close = await straighten(photo, rough, MARGIN, 1400);
  const { data, info } = await close.clone().raw().toBuffer({ resolveWithObject: true });
  const exact = readCorners(await look(sharp(data, { raw: info })), info.width, info.height);
  if (!exact) return null;
  const straight = await straighten({ data, info }, exact, -TRIM, 1200);
  return sharp(await straight.png().toBuffer()).resize(800, 800, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
}
