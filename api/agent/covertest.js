// Temporary, preview only: tries the photo reader on a posted photo. Saves nothing. Removed before merging.
import { createHash } from 'node:crypto';
import { identifyBooks } from '../../server/agent/vision.js';
import { pickMatch } from '../../server/agent/conversation.js';
import { searchBooks, mapBook } from '../../server/shared/isbndb.js';

export const maxDuration = 120;

export async function POST(request) {
  const key = createHash('sha256').update(request.headers.get('x-test-key') || '').digest('hex');
  if (process.env.VERCEL_ENV !== 'preview' || key !== '33be79e6b584975d3b7af2182f6aae445bdf3c75cfb1dcd1a685cc2c5d0fc963') return new Response('Not found', { status: 404 });
  const started = Date.now();
  const { books, unreadable_count } = await identifyBooks({ data: new Uint8Array(await request.arrayBuffer()), mediaType: 'image/jpeg' });
  const read = Date.now() - started;
  const found = await Promise.all(books.map((b) => searchBooks(process.env.ISBN_DB_API_KEY, `${b.title} ${b.author}`.trim(), 20).then((r) => r.map(mapBook)).catch((e) => String(e))));
  return Response.json({ read, isbndb: !!process.env.ISBN_DB_API_KEY, unreadable_count, books: books.map((b, i) => ({ ...b, found: found[i], pick: Array.isArray(found[i]) && found[i].length ? pickMatch(b, { found: true, ...found[i].find((x) => x.cover_image) || found[i][0], matches: found[i] }) : null })) });
}
