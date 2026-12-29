import { createClientFromRequest } from '../server/client.js';
import { answer, borrow, claim, found, giveAway, homeView, release } from "./shared/homeStickers.ts";
import { findSticker, StickerError } from "./shared/stickers.ts";

// The page behind a "This book belongs to:" sticker (/b/<code>). Seeing it and saying "I found it"
// need no sign-in.
// { code, action: 'open' | 'found' | 'claim' | 'release' | 'borrow' | 'give_away', place, message, contact, title, author, isbn, cover_image, due_date }
//   -> { sticker } as homeView gives it; after 'claim' also added: whether the book was new on their shelf
// { action: 'answer', find_id, free } -> { title }, and sticker when a code came with it
const NEEDS_ACCOUNT = ['claim', 'release', 'borrow', 'give_away', 'answer'];

Deno.serve(async (req) => {
  try {
    const { code, action, count, ...details } = await req.json().catch(() => ({}));
    const api = createClientFromRequest(req);
    const user = await api.auth.me().catch(() => null);
    const { entities } = api.asServiceRole;
    if (NEEDS_ACCOUNT.includes(action) && !user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const title = action === 'answer' ? await answer(api, user, details.find_id, details.free === true) : undefined;
    let sticker = await findSticker(entities, code);
    if (!sticker) return Response.json({ sticker: null, title });

    let added;
    if (sticker.kind === 'home') {
      if (action === 'open') {
        if (count) await entities.BookSticker.update(sticker.id, { scans: (sticker.scans || 0) + 1, last_scanned_at: new Date().toISOString() });
      } else if (action === 'found') await found(api, sticker, details);
      else if (action === 'claim') added = await claim(api, sticker, user, details);
      else if (action === 'borrow') await borrow(api, sticker, user, details.due_date);
      else if (action === 'give_away') await giveAway(api, sticker, user);
      else if (action === 'release') {
        if ((await homeView(entities, sticker, user)).role !== 'owner') throw new StickerError("This book isn't on your shelf anymore.", 404);
        await release(entities, sticker);
      } else if (action !== 'answer') return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
    sticker = await findSticker(entities, code);
    return Response.json({ sticker: sticker.kind === 'home' ? await homeView(entities, sticker, user) : { code: sticker.code }, title, added });
  } catch (error) {
    if (error instanceof StickerError || (error.status >= 400 && error.status < 500)) return Response.json({ error: error.message }, { status: error.status });
    console.error('homeSticker', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
