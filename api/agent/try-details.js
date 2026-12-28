// Temporary, for a preview only: what findDetails finds for books on Shelf. Saves nothing.
import { createHash } from 'node:crypto';
import { createEntities } from '../../lib/entities.js';
import { admin } from '../../server/client.js';
import { WANTED, findDetails } from '../../server/agent/bookDetails.js';
import { searchLLM } from '../../server/llm.js';
import { isBlankCover } from '../../server/shared/blankCover.js';
import { bookByIsbn, mapBook, searchBooks } from '../../server/shared/isbndb.js';

export const maxDuration = 300;
export async function GET(request) {
  const url = new URL(request.url);
  const sent = createHash('sha256').update(url.searchParams.get('k') || '').digest('hex');
  if (process.env.VERCEL_ENV !== 'preview' || sent !== '7ec40773bbcfd9421dd3dd642d43613403be13b54e76d8a13e4d77e7d3e8d925') return new Response('', { status: 404 });
  const { Book } = createEntities(admin);
  const lists = await Promise.all(WANTED.flatMap((k) => [null, ''].map((v) => Book.filter({ [k]: v, details_tried: null }, '-created_date', 50))));
  const all = [...new Map(lists.flat().map((b) => [b.id, b])).values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const from = Number(url.searchParams.get('from') || 0), n = Number(url.searchParams.get('n') || 0);
  const key = process.env.ISBN_DB_API_KEY;
  const out = await Promise.all(all.slice(from, from + n).map(async (book) => {
    const steps = [];
    const t = Date.now();
    const src = {
      byIsbn: async (i) => { const r = await bookByIsbn(key, i); steps.push(['isbn', i, r?.title || null]); return r && mapBook(r); },
      find: async (w) => { const r = (await searchBooks(key, w, 20)).map(mapBook); steps.push(['find', w, r.length, r.slice(0, 3).map((b) => b.title + ' / ' + b.author)]); return r; },
      search: async (q) => { const r = await searchLLM(q); steps.push(['web', q.file_urls?.length, r.slice(0, 900)]); return r; },
      isBlank: isBlankCover,
    };
    const got = await findDetails(book, src).catch((e) => ({ error: e.message }));
    if (got.description) got.description = got.description.slice(0, 160);
    if (got.subjects) got.subjects = got.subjects.length;
    return { id: book.id, title: book.title, author: book.author, year: book.published_year, s: Math.round((Date.now() - t) / 1000), got, steps };
  }));
  return Response.json({ key: !!key, total: all.length, tried: (await Book.filter({ details_tried: { $gte: '2026' } }, null, 5)).length, out });
}
