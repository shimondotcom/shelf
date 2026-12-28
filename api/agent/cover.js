// POST /api/agent/cover — "Add cover" on My shelf: cuts the front cover out of a photo and puts it
// on one of the person's own books that has none, as Dewey does. The photo itself isn't kept.
// Counts toward the daily cap on photo scans. Body: { book_id, photo } (a JPEG as base64).
// Returns { cover_image }, or 422 when no whole front cover can be seen.
import { createEntities } from '../../lib/entities.js';
import { createClientFromRequest, admin } from '../../server/client.js';
import { addCover } from '../../server/agent/coverAsk.js';
import { runsBook } from '../../server/shared/household.js';
import { shelfDeps } from '../../server/agent/deps.js';

export const maxDuration = 120;
const db = createEntities(admin);

export async function POST(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const { book_id, photo } = await request.json().catch(() => ({}));
  if (typeof photo !== 'string' || !photo) return Response.json({ error: 'photo is required' }, { status: 400 });

  const quota = await shelfDeps.usePhotoScans(user, 1);
  if (!quota.ok) return Response.json({ error: 'scan limit', limit: quota.limit }, { status: 429 });

  try {
    const { status = 200, ...result } = await addCover(user, { book_id, photo: Buffer.from(photo, 'base64') }, {
      book: async (id) => (await db.Book.filter({ id }))[0], photoCover: shelfDeps.photoCover, setCover: shelfDeps.setCover,
      runs: (u, b) => runsBook(db, u, b),
    });
    return Response.json(result, { status });
  } catch (e) {
    console.error('agent cover', e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
