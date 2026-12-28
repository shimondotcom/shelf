// POST /api/agent/scan — the website's "Scan Shelf", using Dewey's photo reader: ISBN
// barcodes on the backs of books first, then titles. Signed-in users; counts toward
// the daily fair-use cap on photo scans, like Dewey does. Nothing is added here: the page
// shows what was found for review, then adds what they keep.
// Body: { image_path } — a photo the page uploaded to covers/uploads/<auth user id>/.
// Returns { results: [bulkLookupBooks-shaped result per book, owned: already on their shelf], total, unreadable_count, shelf }.
import { createClientFromRequest, admin } from '../../server/client.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { identifyBooks } from '../../server/agent/vision.js';
import { pickMatch, tidy } from '../../server/agent/conversation.js';
import { owns, twin } from '../../server/agent/shelfPhoto.js';

export const maxDuration = 300;
const MAX_BOOKS = 25;
const MAX_ON_SHELF = 80; // read from the spines, as in shelfPhoto.js

export async function POST(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const { image_path } = await request.json().catch(() => ({}));
  if (typeof image_path !== 'string' || !image_path.startsWith(`uploads/${user.auth_user_id}/`) || image_path.includes('..')) {
    return Response.json({ error: 'image_path is required' }, { status: 400 });
  }

  const quota = await shelfDeps.usePhotoScans(user, 1);
  if (!quota.ok) return Response.json({ error: 'scan limit', limit: quota.limit }, { status: 429 });

  try {
    // Read the photo, then delete it: it's someone's living room, not a cover.
    const { data, error } = await admin.storage.from('covers').download(image_path);
    if (error) throw error;
    const image = { data: new Uint8Array(await data.arrayBuffer()), mediaType: data.type };
    await admin.storage.from('covers').remove([image_path]).catch(() => {});

    const { books, unreadable_count, shelf, image: photo } = await identifyBooks(image);
    const seen = new Set();
    const unique = books.filter((b) => {
      const k = b.isbn || `${b.title}|${b.author}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const total = unique.length + unreadable_count;
    const keep = unique.slice(0, shelf ? MAX_ON_SHELF : MAX_BOOKS);

    const byIsbn = keep.filter((b) => b.isbn);
    const isbnHits = byIsbn.length ? await shelfDeps.lookupIsbn(byIsbn.map((b) => b.isbn), user) : [];
    const query = (b) => ({ title: b.title.startsWith('ISBN ') ? '' : b.title, author: b.author });
    // A barcode the catalogue doesn't know falls back to the title, when we read one.
    const byTitle = keep.filter((b, i) => !b.isbn || !isbnHits[byIsbn.indexOf(b)]?.found).filter((b) => query(b).title);
    const titleHits = byTitle.length ? await shelfDeps.lookup(byTitle.map(query), user) : [];

    let results = keep.map((b) => {
      const viaIsbn = b.isbn ? isbnHits[byIsbn.indexOf(b)] : null;
      if (viaIsbn?.found) return { ...tidy(viaIsbn), found: true, query: query(b), matches: viaIsbn.matches || [] };
      const t = byTitle.includes(b) ? titleHits[byTitle.indexOf(b)] : null;
      const matches = t?.found ? (t.matches || []).slice(0, 5).map(tidy) : [];
      const match = pickMatch({ ...query(b), language: b.language }, t);
      if (match && !match.doubtful && b.confidence === 'high') return { ...match, query: query(b), matches };
      return { found: false, query: { ...query(b), isbn: b.isbn || '' }, matches };
    });
    // Photos of a shelf overlap, so a book can be in two of them.
    const existing = await shelfDeps.existingBooks(user);
    const read = (r) => ({ ...r.query, match: r.found ? r : null });
    if (shelf) results = results.filter((r, i) => !results.slice(0, i).some((x) => twin(read(x), read(r))));
    for (const r of results) r.owned = owns(read(r), existing);
    // No cover in the catalogue: another edition's, or the one in a photo of just this book.
    await Promise.all(results.map(async (r) => {
      if (r.cover_image && !await shelfDeps.blankCover(r.cover_image)) return;
      const book = r.found ? r : r.query;
      r.cover_image = await shelfDeps.coverFor(user, book, total === 1 ? photo : null);
    }));
    return Response.json({ results, total, unreadable_count, shelf: !!shelf });
  } catch (e) {
    console.error('agent scan', e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
