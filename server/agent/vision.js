// Reads a photo of books (spines, covers, or backs) and returns what it can identify.
//
// 1. Barcodes: EAN-13 barcodes on the backs are decoded straight from the full-
//    resolution photo. A decoded barcode is an exact ISBN.
// 2. Overview: the vision model looks at the whole photo and lists every book, with
//    its title, author, where it is, and how sure it is.
// 3. Close-ups: books still without an ISBN are cut out of the full-resolution photo
//    and shown to the model one by one, so it can read small print like the ISBN
//    under a barcode it couldn't decode. Front covers that were read are done by then.
//
// A photo of a whole shelf is read differently: the overview only says where the rows of
// spines are, and spines.js reads them.
import sharp from 'sharp';
import { invokeLLM } from '../llm.js';
import { findIsbnBarcodes } from './barcodes.js';
import { toIsbn13 } from './isbn.js';
import { readSpines } from './spines.js';

const OVERVIEW = `You are looking at a photo someone sent of their books. It may show spines on a shelf, a stack, front covers, or the backs of books laid out side by side.

Identify every distinct physical book, once each (a back cover's title, blurb and barcode are all the same book). For each one return:
- title: the book's title (expand truncated text when you recognise the book), never a quote or blurb from the cover, a series name or another book it mentions ("from the author of ..."), and "" if you can't tell (never a description like "unknown yellow book"). Keep the original language and script (Hebrew stays Hebrew).
- author: the author, or "" if you can't tell
- isbn: the ISBN if you can clearly read it printed on the book, digits only, else "". Never guess a digit.
- visible_text: the exact text you can actually read for this book
- language: the language this copy is in, as a three-letter code ("eng", "heb", "fra"), or "" if you can't tell
- side: which side of the book is up: "front", "back" or "spine"
- looks: 2 to 5 plain words so the owner can spot it, colour first, e.g. "blue hardcover", "white paperback with red title"
- confidence: "high" if you are sure which book it is; "medium" if you are inferring from partial text; "low" if you are mostly guessing
- box: where the whole book is in the photo, as [left, top, right, bottom] fractions of the image width and height (0 to 1)

Rules:
- Do not invent books. Include every book you can see at least partly, even the back of a book with only a barcode.
- Also count the books you can see but cannot read at all (unreadable_count).
- Order books as they appear: left to right, top to bottom.

place: true only when the photo is of a spot where books were left for someone to find, with the surroundings clearly part of the picture: a doorstep, a front door, a hallway, a stairwell, a mailbox, a bag on a door handle. false for a photo taken to show the books themselves, also when they lie on a table, a bed, a shelf or the floor.

shelf: true only when the photo mostly shows 5 or more books by their spines, standing in a row or lying in a stack, as on a bookshelf. false when front covers or backs are showing. When it is true, return books as [] and unreadable_count as 0 (the spines are read later, from close up), and fill in rows, else [].
rows: each shelf of standing books, or each stack, top to bottom then left to right:
- box: where those books are, from the first to the last and as tall as they are, as [left, top, right, bottom] fractions of the image (0 to 1)
- count: about how many books are in it
- stack: true if they lie flat on top of each other, false if they stand side by side
Leave out rows in the far background.`;

const OVERVIEW_SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          author: { type: 'string' },
          isbn: { type: 'string' },
          visible_text: { type: 'string' },
          language: { type: 'string' },
          side: { type: 'string', enum: ['front', 'back', 'spine'] },
          looks: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          box: { type: 'array', items: { type: 'number' } },
        },
        required: ['title', 'author', 'isbn', 'visible_text', 'language', 'side', 'looks', 'confidence', 'box'],
      },
    },
    unreadable_count: { type: 'number' },
    place: { type: 'boolean' },
    shelf: { type: 'boolean' },
    rows: {
      type: 'array',
      items: {
        type: 'object',
        properties: { box: { type: 'array', items: { type: 'number' } }, count: { type: 'number' }, stack: { type: 'boolean' } },
        required: ['box', 'count', 'stack'],
      },
    },
  },
  required: ['books', 'unreadable_count', 'place', 'shelf', 'rows'],
};

const CLOSEUP = `Each image is a close-up of one book from a photo, in order (image 1, image 2, ...). For each image, read:
- isbn: the ISBN printed on it (usually "ISBN 978-..." above or below the barcode), digits only, or "" if not legible. Copy every digit exactly; never guess one.
- title and author, if printed, else "".
Return one entry per image, with its index starting at 1.`;

const CLOSEUP_SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: { index: { type: 'number' }, isbn: { type: 'string' }, title: { type: 'string' }, author: { type: 'string' } },
        required: ['index', 'isbn', 'title', 'author'],
      },
    },
  },
  required: ['books'],
};

const isHeic = (buf, type) => /hei[cf]/i.test(type || '') || /^ftyp(heic|heix|hevc|mif1|msf1)/.test(buf.subarray(4, 12).toString('latin1'));

// Any photo -> upright full-resolution JPEG bytes.
export async function toJpeg(image) {
  let buf = typeof image.data === 'string' ? Buffer.from(image.data, 'base64') : Buffer.from(image.data);
  if (isHeic(buf, image.mediaType)) {
    const { default: convert } = await import('heic-convert');
    buf = Buffer.from(await convert({ buffer: buf, format: 'JPEG', quality: 0.92 }));
  }
  return sharp(buf).rotate().jpeg({ quality: 90 }).toBuffer();
}

// A photo to pass on to someone: big enough to see the details, small enough to load on a phone.
export const smallJpeg = async (image) => sharp(await toJpeg(image)).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();

const clamp = (v) => Math.min(1, Math.max(0, Number(v) || 0));
export function cropBox(box, pad = 0.02) {
  const [l, t, r, b] = (box || []).map(clamp);
  if (!(r > l && b > t)) return null;
  return [clamp(l - pad), clamp(t - pad), clamp(r + pad), clamp(b + pad)];
}

export async function crop(jpeg, box, maxSide = 1400) {
  const { width: W, height: H } = await sharp(jpeg).metadata();
  const [l, t, r, b] = cropBox(box);
  const region = { left: Math.floor(l * W), top: Math.floor(t * H), width: Math.max(1, Math.round((r - l) * W)), height: Math.max(1, Math.round((b - t) * H)) };
  return sharp(jpeg).extract(region).resize(maxSide, maxSide, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
}

// How far a point is from a box (0 when inside).
const gap = (pt, box) => Math.hypot(Math.max(box[0] - pt[0], 0, pt[0] - box[2]), Math.max(box[1] - pt[1], 0, pt[1] - box[3]));
const centre = (box) => [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
const area = (box) => (box[2] - box[0]) * (box[3] - box[1]);
export function overlap(a, b) {
  if (!a || !b) return 0;
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(area(a), area(b));
}
const rank = { high: 3, medium: 2, low: 1 };

// The model sometimes lists one book several times (a title, then a blurb from the
// same back cover). Keep one entry per place in the photo: the most confident.
export function onePerBook(books) {
  const kept = [];
  for (const b of [...books].sort((x, y) => (rank[y.confidence] || 0) - (rank[x.confidence] || 0))) {
    if (kept.some((k) => overlap(k.box, b.box) > 0.5)) continue;
    kept.push(b);
  }
  return books.filter((b) => kept.includes(b));
}

// image: { data, mediaType } -> { books, unreadable_count, place, image: { data: jpeg, mediaType } },
// and for a photo of a shelf, shelf: true and more (spines.js).
export async function identifyBooks(image, { llm = invokeLLM, barcodes = findIsbnBarcodes } = {}) {
  const jpeg = await toJpeg(image);
  const preview = await sharp(jpeg).resize(1568, 1568, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();

  const [overview, codes] = await Promise.all([
    llm({ prompt: OVERVIEW, images: [{ data: preview, mediaType: 'image/jpeg' }], response_json_schema: OVERVIEW_SCHEMA }),
    barcodes({ data: jpeg }).catch((e) => { console.error('barcodes', e.message); return []; }),
  ]);

  if (overview?.shelf) {
    const read = await readSpines(jpeg, overview.rows, { llm });
    console.log('agent shelf', JSON.stringify({ rows: overview.rows, read: read.books.length, unread: read.unreadable_count }));
    return { ...read, shelf: true, place: false, image: { data: jpeg, mediaType: 'image/jpeg' } };
  }

  const listed = (overview?.books || [])
    .map((b) => ({
      title: (b.title || '').trim(),
      author: (b.author || '').trim(),
      isbn: toIsbn13(b.isbn) || '',
      visible_text: (b.visible_text || '').trim(),
      language: b.language || '',
      side: b.side || '',
      looks: (b.looks || '').trim(),
      confidence: b.confidence || 'low',
      box: cropBox(b.box, 0),
    }))
    .filter((b) => b.title || b.isbn || b.visible_text);
  const books = onePerBook(listed);

  // Match barcodes to books, best fits first, one barcode per book. A fit is how far
  // the barcode is outside the book's (rough) box, then how far from its middle, so a
  // big box that spills over a neighbour doesn't take the neighbour's barcode.
  const fits = [];
  // One book and one barcode: the barcode is right when the printed digits were read differently.
  const sole = books.length === 1 && codes.length === 1;
  for (const code of codes) {
    const at = centre(code.box);
    for (const b of books) {
      if (!b.box || (b.isbn && b.isbn !== code.isbn && !sole)) continue;
      const out = gap(at, b.box);
      if (out > 0.15) continue;
      const [cx, cy] = centre(b.box);
      fits.push({ code, b, cost: out * 3 + Math.hypot(at[0] - cx, at[1] - cy) });
    }
  }
  const usedCodes = new Set();
  const usedBooks = new Set();
  for (const { code, b } of fits.sort((x, y) => x.cost - y.cost)) {
    if (usedCodes.has(code) || usedBooks.has(b)) continue;
    usedCodes.add(code);
    usedBooks.add(b);
    Object.assign(b, { isbn: code.isbn, isbn_source: 'barcode' });
  }
  for (const code of codes) {
    if (usedCodes.has(code) || books.some((b) => b.isbn === code.isbn)) continue;
    books.push({ title: '', author: '', isbn: code.isbn, isbn_source: 'barcode', visible_text: '', looks: '', confidence: 'high', box: cropBox(code.box, 0.08) });
  }
  console.log('agent identify', JSON.stringify({
    codes: codes.map((c) => [c.isbn, c.box.map((v) => +v.toFixed(2))]),
    books: books.map((b) => [b.title.slice(0, 40), b.isbn, b.confidence, b.box && b.box.map((v) => +v.toFixed(2))]),
  }));

  // Close-ups for books still without an ISBN. A front cover has none, so one we could
  // already read isn't looked at again.
  const need = books.filter((b) => !b.isbn && b.box && !(b.side === 'front' && b.title && b.confidence === 'high'));
  if (need.length) {
    try {
      const crops = await Promise.all(need.map((b) => crop(jpeg, b.box)));
      const r = await llm({ prompt: CLOSEUP, images: crops.map((data) => ({ data, mediaType: 'image/jpeg' })), response_json_schema: CLOSEUP_SCHEMA });
      for (const c of r?.books || []) {
        const b = need[c.index - 1];
        if (!b) continue;
        const isbn = toIsbn13(c.isbn);
        if (isbn) Object.assign(b, { isbn, isbn_source: 'closeup' });
        if (!b.title && c.title) Object.assign(b, { title: c.title.trim(), author: b.author || (c.author || '').trim() });
      }
    } catch (e) {
      console.error('closeups', e.message);
    }
  }

  return {
    books: books.map((b) => ({ ...b, title: b.title || (b.isbn ? `ISBN ${b.isbn}` : b.visible_text) })),
    unreadable_count: Math.max(0, Math.round(overview?.unreadable_count || 0)),
    place: overview?.place === true,
    image: { data: jpeg, mediaType: 'image/jpeg' },
  };
}

// Stroke glyphs on a 10x16 grid, so labels draw without relying on fonts being
// installed on the server.
const GLYPHS = {
  0: 'M0,0 H10 V16 H0 Z', 1: 'M2,3 L5,0 V16', 2: 'M0,0 H10 V8 H0 V16 H10', 3: 'M0,0 H10 V16 H0 M0,8 H10',
  4: 'M0,0 V8 H10 M10,0 V16', 5: 'M10,0 H0 V8 H10 V16 H0', 6: 'M10,0 H0 V16 H10 V8 H0', 7: 'M0,0 H10 V16',
  8: 'M0,0 H10 V16 H0 Z M0,8 H10', 9: 'M10,8 H0 V0 H10 V16 H0', '*': 'M5,1 V15 M0,4.5 L10,11.5 M0,11.5 L10,4.5',
};

// The photo with a box and a label on each book we need to ask about:
// marks = [{ box, label: '1' | '*', color }]. Returns a JPEG, at most 1600px.
export async function annotate(jpeg, marks) {
  const img = sharp(jpeg).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true });
  const small = await img.jpeg({ quality: 85 }).toBuffer();
  const { width: W, height: H } = await sharp(small).metadata();
  const unit = Math.max(W, H) / 1600;
  const stroke = Math.max(3, Math.round(5 * unit));
  const r = Math.round(34 * unit);
  const shapes = marks.filter((m) => m.box).map((m) => {
    const [l, t, rr, b] = m.box;
    const x = l * W, y = t * H, w = (rr - l) * W, h = (b - t) * H;
    const cx = Math.min(W - r, Math.max(r, x + w / 2)), cy = Math.min(H - r, Math.max(r, y + h / 2));
    const chars = String(m.label).split('').filter((c) => GLYPHS[c]);
    const s = (r * 0.9) / 16; // glyph scale
    const gw = 10 * s, gap = 4 * s, total = chars.length * gw + (chars.length - 1) * gap;
    const glyphs = chars.map((c, i) =>
      `<path d="${GLYPHS[c]}" transform="translate(${cx - total / 2 + i * (gw + gap)},${cy - 8 * s}) scale(${s})" fill="none" stroke="#fff" stroke-width="${(stroke * 0.8) / s}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${m.color}" stroke-width="${stroke}" rx="${stroke * 2}"/>`
      + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${m.color}" stroke="#fff" stroke-width="${stroke * 0.6}"/>${glyphs}`;
  }).join('');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${shapes}</svg>`);
  return sharp(small).composite([{ input: svg }]).jpeg({ quality: 85 }).toBuffer();
}
