// POST /api/agent/covers { title } — an admin fills in the missing cover of a book of their
// own from the photo of it they sent Dewey, which Twilio still has.
import { createClientFromRequest } from '../../server/client.js';
import { titlesAgree } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { identifyBooks } from '../../server/agent/vision.js';
import { downloadMedia, photosFrom } from '../../server/agent/channels/twilio.js';
import { createEntities } from '../../lib/entities.js';
import { admin } from '../../server/client.js';

export const maxDuration = 120;
const db = createEntities(admin);

export async function POST(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
  const { title } = await request.json().catch(() => ({}));
  const book = (await shelfDeps.reading(user)).reading.find((b) => b.title === title);
  if (!book || book.cover_image) return Response.json({ error: 'No such book without a cover' }, { status: 404 });
  const [link] = await db.WhatsappLink.filter({ user_id: user.id }, null, 1);
  if (!link) return Response.json({ error: 'No connected number' }, { status: 404 });

  try {
    const tried = [];
    for (const url of await photosFrom(link.phone, 6)) {
      const { books, image } = await identifyBooks(await downloadMedia({ url }));
      const [seen] = books;
      const same = books.length === 1 && titlesAgree(seen.title, title);
      const cover_image = same ? await shelfDeps.coverFor(user, book, image) : '';
      tried.push({ books: books.length, same, cover: !!cover_image });
      if (!cover_image) continue;
      await shelfDeps.saveReading(user, { action: 'update', id: book.id, book_id: book.book_id, cover_image });
      return Response.json({ cover_image, tried });
    }
    return Response.json({ cover_image: '', tried });
  } catch (e) {
    console.error('agent covers', e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
