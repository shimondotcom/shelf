// Temporary, previews only: runs the real reader on the made-up pictures in public/spine-test.
import { readFileSync } from 'node:fs';
import { identifyBooks } from '../../server/agent/vision.js';
import { pickMatch } from '../../server/agent/conversation.js';
import { searchBooks, mapBook } from '../../server/shared/isbndb.js';
import { interpretShelf } from '../../server/agent/interpret.js';

export const maxDuration = 300;
export async function GET(request) {
  if (process.env.VERCEL_ENV !== 'preview') return new Response('', { status: 404 });
  const n = Number(new URL(request.url).searchParams.get('n'));
  if (n === 9) {
    const books = [['Emma', 'Jane Austen'], ['Sapiens', 'Yuval Noah Harari'], ['Dracula', 'Bram Stoker'], ['Dune', 'Frank Herbert']].map(([title, author]) => ({ title, author }));
    const said = ['everything apart from the vampire one', 'thanks!', 'what is number 2 about?', 'כולם חוץ מהררי', 'the last one is actually Dune Messiah, rest are good', 'also add Middlemarch', 'perfect', 'add the Austen and the Stoker, not the others'];
    return Response.json(await Promise.all(said.map(async (s) => [s, await interpretShelf(s, books)])));
  }
  process.env.TURN = new URL(request.url).searchParams.get('turn') || '';
  if (![1, 2, 3, 4, 5].includes(n)) return new Response('', { status: 404 });
  const t0 = Date.now();
  const r = await identifyBooks({ data: readFileSync(new URL(`../../public/spine-test/${n}.jpg`, import.meta.url)), mediaType: 'image/jpeg' });
  const t1 = Date.now();
  const found = await Promise.all(r.books.map((b) => searchBooks(process.env.ISBN_DB_API_KEY, `${b.title} ${b.author}`.trim(), 20).catch(() => [])));
  const books = r.books.map((b, i) => { const m = found[i].map(mapBook); const p = pickMatch(b, m.length ? { found: true, ...m[0], matches: m } : null); return [b.title, b.author, b.confidence, m.length, p && `${p.title} | ${p.author} | ${p.doubtful}`]; });
  return Response.json({ shelf: !!r.shelf, unread: r.unreadable_count, more: r.more, key: !!process.env.ISBN_DB_API_KEY, reading: t1 - t0, looking: Date.now() - t1, n: books.length, books: new URL(request.url).searchParams.get('all') ? books : r.books.map((b) => b.title + (b.confidence === 'high' ? '' : ' ?')) });
}
