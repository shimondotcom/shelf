import { createClientFromRequest } from '../server/client.js';
import { tellWishers } from "./shared/streetWishes.ts";
import { findSticker, left, lookUp, nameBook, StickerError, stickerPage, taken } from "./shared/stickers.ts";

// The page behind the QR sticker in a book (/b/<code>). No sign-in, and nothing is kept about
// who scanned it.
// { code, action: 'open' | 'look_up' | 'name' | 'taken' | 'left', isbn, title, author, bookcase_id }
//   -> { sticker } | { books }
Deno.serve(async (req) => {
  try {
    const { code, action, count, ...details } = await req.json().catch(() => ({}));
    const api = createClientFromRequest(req);
    const { entities } = api.asServiceRole;
    const sticker = await findSticker(entities, code);
    if (!sticker) return Response.json({ sticker: null });
    const key = Deno.env.get('ISBN_DB_API_KEY');

    // Somebody's own book: the page asks homeSticker instead. Only looking up a book works the same.
    if (sticker.kind === 'home' && action !== 'look_up') return Response.json({ sticker: { code: sticker.code, home: true } });
    if (action === 'look_up') return Response.json(await lookUp(entities, sticker, details, key));
    if (action === 'open') {
      if (count) await entities.BookSticker.update(sticker.id, { scans: (sticker.scans || 0) + 1, last_scanned_at: new Date().toISOString() });
    } else if (action === 'name') await nameBook(entities, sticker, details, key);
    else if (action === 'taken') await taken(entities, sticker);
    else if (action === 'left') await tellWishers(api, sticker, await left(entities, sticker, details.bookcase_id));
    else return Response.json({ error: 'Unknown action' }, { status: 400 });

    return Response.json({ sticker: await stickerPage(entities, action === 'name' ? await findSticker(entities, code) : sticker) });
  } catch (error) {
    if (error instanceof StickerError) return Response.json({ error: error.message }, { status: error.status });
    console.error('bookSticker', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
