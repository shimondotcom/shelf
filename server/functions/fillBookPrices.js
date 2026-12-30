// Generated from functions/fillBookPrices.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { listPrice } from "../shared/isbndb.js";
const A_RUN = 150;
const LONGEST = 3 * 60 * 1e3;
const TRIES = 3;
var stdin_default = (async (req) => {
  try {
    const { Book } = createClientFromRequest(req).asServiceRole.entities;
    const apiKey = Deno.env.get("ISBN_DB_API_KEY");
    if (!apiKey) return Response.json({ skipped: "no ISBNdb key" });
    const start = Date.now();
    const line = (await Book.filter({ price_isbn: null }, "-created_date", 1e3)).filter((b) => /^(\d{9}[\dXx]|\d{13})$/.test(String(b.isbn || "").replace(/[^\dXx]/g, ""))).slice(0, A_RUN);
    let priced = 0, looked = 0;
    const one = async (book) => {
      try {
        const list_price = await listPrice(apiKey, book.isbn.replace(/[^\dXx]/g, ""));
        await Book.update(book.id, { price_isbn: book.isbn, list_price });
        looked++;
        if (list_price) priced++;
      } catch (e) {
        console.error("book price", book.id, e.message);
        const price_failed = (book.price_failed || 0) + 1;
        await Book.update(book.id, { price_failed, ...price_failed >= TRIES && { price_isbn: book.isbn } }).catch(() => {
        });
      }
    };
    await Promise.all([1, 2].map(async () => {
      while (line.length && Date.now() - start < LONGEST) await one(line.shift());
    }));
    return Response.json({ looked, priced });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
