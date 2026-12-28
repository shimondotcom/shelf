// Temporary, for a preview only: what findDetails finds for books given in the request. Saves nothing.
import { createHash } from 'node:crypto';
import { findDetails } from '../../server/agent/bookDetails.js';
import { searchLLM } from '../../server/llm.js';
import { isBlankCover } from '../../server/shared/blankCover.js';
import { bookByIsbn, mapBook, searchBooks } from '../../server/shared/isbndb.js';

export const maxDuration = 300;
export async function POST(request) {
  const sent = createHash('sha256').update(request.headers.get('x-try') || '').digest('hex');
  if (process.env.VERCEL_ENV !== 'preview' || sent !== '7ec40773bbcfd9421dd3dd642d43613403be13b54e76d8a13e4d77e7d3e8d925') return new Response('', { status: 404 });
  const { book } = await request.json();
  const key = process.env.ISBN_DB_API_KEY;
  const steps = [];
  const t = Date.now();
  try {
    const got = await findDetails(book, {
      byIsbn: async (i) => { const r = await bookByIsbn(key, i); steps.push(['isbn', i, r?.title || null]); return r && mapBook(r); },
      find: async (w) => { const r = (await searchBooks(key, w, 20)).map(mapBook); steps.push(['find', w, r.slice(0, 4).map((b) => b.title + ' / ' + b.author + ' / ' + b.isbn13)]); return r; },
      search: async (q) => { const r = await searchLLM(q); steps.push(['web', q.file_urls?.length, r.slice(0, 1500)]); return r; },
      isBlank: isBlankCover,
    });
    return Response.json({ key: !!key, ms: Date.now() - t, got, steps });
  } catch (e) { return Response.json({ key: !!key, ms: Date.now() - t, error: e.message, steps }); }
}
