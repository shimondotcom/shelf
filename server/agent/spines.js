// Reads the spines on a photo of a whole shelf (Shimon, December 2026: people have many books and
// don't want to take them all out). vision.js has seen that it's a shelf and where its rows are.
// Spine text is small, so each row is cut into pieces of a few books, and the pieces are read
// side by side, enlarged, from the full-resolution photo. Each piece is also shown turned to both
// sides: English spines read downwards and Hebrew ones upwards, and without that he misread and
// skipped Hebrew titles (checked December 2026).
import sharp from 'sharp';
import { invokeLLM } from '../llm.js';

const PER_PIECE = 8; // books in one piece
const MOST_PIECES = 14; // about a bookcase; more is too small to read anyway
const OVERLAP = 0.18; // of a piece, so a book cut by one is whole in the next
const LONG_SIDE = 2000;

const PROMPT = `This is a piece of a photo of someone's bookshelf. The books show their spines, and the text usually runs sideways, up or down.

List every book whose spine is whole in this piece, in order: left to right, or top to bottom if they lie in a stack. For each:
- title: the title on the spine, in its own language and script (Hebrew stays Hebrew). When you recognise the book, complete a title that is cut off or hidden. For one volume of a set, write the title, a comma and the number ("Mishnah Berurah, volume 3"), never a colon. Not the publisher or the series.
- author: the author on the spine, or the well-known author of a book you recognise, else "".
- language: the language of the book, as a three-letter code ("eng", "heb", "fra"), or "".
- confidence: "high" only if you can really read the title or enough of it to be sure which book it is; "medium" if you read part of it and infer the rest; "low" if you are mostly guessing.

unreadable_count: how many more books have their whole spine in this piece but can't be read.

Never invent a book, and never list one because it often stands next to the others. Leave out, and don't count, a book that the left or right edge of the picture cuts off (in a stack, the top or bottom edge): it is in the next piece. Things that aren't books don't count.`;

const TURNED = `

The second and third pictures are the same piece turned a quarter to each side, so that sideways text is upright in one of them. Read the text there, and take the order from the first picture. List each book once.`;

const text = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: { title: text, author: text, language: text, confidence: { type: 'string', enum: ['high', 'medium', 'low'] } },
        required: ['title', 'author', 'language', 'confidence'],
      },
    },
    unreadable_count: { type: 'number' },
  },
  required: ['books', 'unreadable_count'],
};

const clamp = (v) => Math.min(1, Math.max(0, Number(v) || 0));

// rows: [{ box: [l, t, r, b], count, stack }] -> boxes to cut out, row by row, each with its row.
export function pieces(rows) {
  const cuts = [];
  const good = (rows || []).filter((r) => r.box?.length === 4 && clamp(r.box[2]) - clamp(r.box[0]) > 0.03 && clamp(r.box[3]) - clamp(r.box[1]) > 0.03);
  for (const [row, { box, count, stack }] of (good.length ? good : [{ box: [0, 0, 1, 1], count: 24 }]).entries()) {
    // The boxes are rough, so take a little more around them.
    const [l, t, r, b] = [clamp(box[0] - 0.02), clamp(box[1] - 0.02), clamp(box[2] + 0.02), clamp(box[3] + 0.02)];
    const [from, to] = stack ? [t, b] : [l, r];
    const n = Math.max(1, Math.ceil((Number(count) || PER_PIECE) / PER_PIECE));
    const size = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const a = Math.max(from, from + i * size - (i ? size * OVERLAP : 0));
      const z = Math.min(to, from + (i + 1) * size + (i < n - 1 ? size * OVERLAP : 0));
      cuts.push({ row, stack: !!stack, box: stack ? [l, a, r, z] : [a, t, z, b] });
    }
  }
  return cuts;
}

const plain = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// The same spine read twice: the same title, or one a longer version of the other.
export function same(a, b) {
  const [x, y] = [plain(a.title), plain(b.title)].sort((m, n) => m.length - n.length);
  return !!x && (x === y || (x.split(' ').length >= 3 && y.startsWith(`${x} `)) || (!!plain(a.author) && plain(a.author) === plain(b.author) && slip(x, y)));
}
// A letter or two misread or cut off, but not another volume: words of one or two letters, and
// numbers, must be the same.
function slip(x, y) {
  const [p, q] = [x.split(' '), y.split(' ')];
  return p.length === q.length && x.length >= 6 && distance(x, y) <= 2
    && p.every((w, i) => w === q[i] || (Math.min(w.length, q[i].length) > 2 && !/\d/.test(w + q[i])));
}
export function distance(x, y) {
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return row[y.length];
}

// Two neighbouring pieces share a strip: the end of the first is the start of the second.
export function join(a, b) {
  for (let n = Math.min(3, a.length, b.length); n > 0; n--) {
    if (a.slice(-n).every((x, i) => same(x, b[i]))) return [...a, ...b.slice(n)];
  }
  const near = a.slice(-3);
  return [...a, ...b.filter((x, i) => i > 2 || !near.some((y) => same(x, y)))];
}

// jpeg: the full-resolution photo -> { books, unreadable_count, more }. more: there were more
// rows than he reads at once. Books he'd be guessing at count as unreadable.
export async function readSpines(jpeg, rows, { llm = invokeLLM } = {}) {
  const { width: W, height: H } = await sharp(jpeg).metadata();
  const all = pieces(rows);
  const cuts = all.slice(0, MOST_PIECES);
  const seen = await Promise.all(cuts.map(async ({ box: [l, t, r, b], stack }) => {
    const region = { left: Math.floor(l * W), top: Math.floor(t * H) };
    region.width = Math.max(1, Math.min(W - region.left, Math.round((r - l) * W)));
    region.height = Math.max(1, Math.min(H - region.top, Math.round((b - t) * H)));
    // Enlarging helps with small print, up to a point.
    const side = Math.min(LONG_SIDE, 3 * Math.max(region.width, region.height));
    const data = await sharp(jpeg).extract(region).resize(side, side, { fit: 'inside', kernel: 'lanczos3' }).jpeg({ quality: 90 }).toBuffer();
    const turned = !stack ? await Promise.all([90, 270].map((d) => sharp(data).rotate(d).jpeg({ quality: 90 }).toBuffer())) : [];
    return llm({ prompt: stack ? PROMPT : PROMPT + TURNED, images: [data, ...turned].map((x) => ({ data: x, mediaType: 'image/jpeg' })), response_json_schema: SCHEMA })
      .catch((e) => { console.error('agent spines', e.message); return null; });
  }));
  if (seen.every((s) => !s)) throw new Error('no piece of the shelf could be read');

  let unreadable = 0;
  const byRow = new Map();
  cuts.forEach(({ row }, i) => {
    const read = (seen[i]?.books || []).map((b) => ({ ...b, title: String(b.title || '').trim(), author: String(b.author || '').trim() })).filter((b) => b.title);
    unreadable += Math.max(0, Math.round(seen[i]?.unreadable_count || 0));
    byRow.set(row, join(byRow.get(row) || [], read));
  });
  const books = [...byRow.values()].flat();
  const sure = books.filter((b) => b.confidence !== 'low');
  return {
    books: sure.map((b) => ({ title: b.title, author: b.author, isbn: '', visible_text: b.title, language: b.language || '', side: 'spine', looks: '', confidence: b.confidence, box: null })),
    unreadable_count: unreadable + books.length - sure.length,
    more: all.length > cuts.length || seen.some((s) => !s),
  };
}
