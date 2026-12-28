// Generated from functions/fillBookDetails.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { WANTED, findDetails } from "../agent/bookDetails.js";
import { searchLLM } from "../llm.js";
import { isBlankCover } from "../shared/blankCover.js";
import { bookByIsbn, mapBook, searchBooks } from "../shared/isbndb.js";
const MINUTE = 60 * 1e3;
const SETTLED = 10 * MINUTE;
const LONGEST = 3 * MINUTE;
const A_DAY = 200;
const TRIES = 3;
var stdin_default = (async (req) => {
  try {
    const { Book } = createClientFromRequest(req).asServiceRole.entities;
    const start = Date.now();
    const today = await Book.filter({ details_tried: { $gte: new Date(start - 24 * 60 * MINUTE).toISOString() } }, null, A_DAY);
    const room = A_DAY - today.length;
    const lists = await Promise.all(WANTED.flatMap((k) => [null, ""].map((v) => Book.filter({ [k]: v, details_tried: null }, "-created_date", 50))));
    const books = [...new Map(lists.flat().map((b) => [b.id, b])).values()].filter((b) => b.title && start - new Date(b.created_date).getTime() > SETTLED).slice(0, Math.max(0, room));
    const apiKey = Deno.env.get("ISBN_DB_API_KEY");
    const sources = {
      byIsbn: async (isbn) => {
        const r = await bookByIsbn(apiKey, isbn);
        return r && mapBook(r);
      },
      find: async (words) => (await searchBooks(apiKey, words, 20)).map(mapBook),
      search: searchLLM,
      isBlank: isBlankCover
    };
    let filled = 0;
    const one = async (book) => {
      await Book.update(book.id, { details_tried: (/* @__PURE__ */ new Date()).toISOString() });
      try {
        const found = await findDetails(book, sources);
        if (!found.details_filled) return;
        const [now] = await Book.filter({ id: book.id }, null, 1);
        if (!now || now.title !== book.title || now.isbn !== book.isbn) return;
        const { details_filled, needs_isbn, ...fields } = found;
        const still = Object.fromEntries(Object.entries(fields).filter(([k]) => now[k] == null || now[k] === "" || now[k].length === 0));
        if (!Object.keys(still).length) return;
        await Book.update(book.id, { ...still, ...needs_isbn && { needs_isbn }, details_filled: { ...details_filled, fields: Object.keys(still) } });
        filled++;
      } catch (e) {
        console.error("book details", book.id, e.message);
        const details_failed = (book.details_failed || 0) + 1;
        await Book.update(book.id, { details_failed, ...details_failed < TRIES && { details_tried: null } }).catch(() => {
        });
      }
    };
    const line = [...books];
    await Promise.all([1, 2, 3].map(async () => {
      while (line.length && Date.now() - start < LONGEST) await one(line.shift());
    }));
    return Response.json({ filled, left: line.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
