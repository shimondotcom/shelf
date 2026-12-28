import { createClientFromRequest } from '../server/client.js';
import { WANTED, findDetails } from '../server/agent/bookDetails.js';
import { searchLLM } from '../server/llm.js';
import { isBlankCover } from "./shared/blankCover.ts";
import { bookByIsbn, mapBook, searchBooks } from "./shared/isbndb.ts";

const MINUTE = 60 * 1000;
const SETTLED = 10 * MINUTE; // Dewey may still be hearing that he read it wrong
const LONGEST = 3 * MINUTE; // no new book after this: the job may run for five minutes
const A_DAY = 200; // each can cost a web search
const TRIES = 3;

// Every 10 minutes: looks up what books on Shelf are missing (server/agent/bookDetails.js), once
// for each book. Fills only what is empty, and tells nobody.
Deno.serve(async (req) => {
  try {
    const { Book } = createClientFromRequest(req).asServiceRole.entities;
    const start = Date.now();
    const today = await Book.filter({ details_tried: { $gte: new Date(start - 24 * 60 * MINUTE).toISOString() } }, null, A_DAY);
    const room = A_DAY - today.length;
    const lists = await Promise.all(WANTED.flatMap((k) => [null, ''].map((v) => Book.filter({ [k]: v, details_tried: null }, '-created_date', 50))));
    const books = [...new Map(lists.flat().map((b) => [b.id, b])).values()]
      .filter((b) => b.title && start - new Date(b.created_date).getTime() > SETTLED).slice(0, Math.max(0, room));

    const apiKey = Deno.env.get('ISBN_DB_API_KEY');
    const sources = {
      byIsbn: async (isbn: string) => { const r = await bookByIsbn(apiKey, isbn); return r && mapBook(r); },
      find: async (words: string) => (await searchBooks(apiKey, words, 20)).map(mapBook),
      search: searchLLM,
      isBlank: isBlankCover,
    };
    let filled = 0;
    const one = async (book) => {
      // Noted first, so a book that breaks the job isn't tried forever.
      await Book.update(book.id, { details_tried: new Date().toISOString() });
      try {
        const found = await findDetails(book, sources);
        if (!found.details_filled) return;
        // Read again: they may have changed or deleted it meanwhile.
        const [now] = await Book.filter({ id: book.id }, null, 1);
        if (!now || now.title !== book.title || now.isbn !== book.isbn) return;
        const { details_filled, needs_isbn, ...fields } = found;
        const still = Object.fromEntries(Object.entries(fields).filter(([k]) => now[k] == null || now[k] === '' || now[k].length === 0));
        if (!Object.keys(still).length) return;
        await Book.update(book.id, { ...still, ...(needs_isbn && { needs_isbn }), details_filled: { ...details_filled, fields: Object.keys(still) } });
        filled++;
      } catch (e) {
        console.error('book details', book.id, e.message);
        const details_failed = (book.details_failed || 0) + 1;
        await Book.update(book.id, { details_failed, ...(details_failed < TRIES && { details_tried: null }) }).catch(() => {}); // deleted meanwhile
      }
    };
    // Three at a time: ISBNdb allows only a few requests a second.
    const line = [...books];
    await Promise.all([1, 2, 3].map(async () => {
      while (line.length && Date.now() - start < LONGEST) await one(line.shift());
    }));
    return Response.json({ filled, left: line.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
