import { createClientFromRequest } from '../server/client.js';
import { activate, findSticker, StickerError, undoActivation } from "./shared/stickers.ts";

// Admin → Book stickers → "Activate stickers": someone at a street bookcase scans a new sticker and
// the book it's in (src/components/admin/ActivateStickers.jsx). People who asked Dewey for one of
// these books hear from the daily job, not at once, so a mistake can still be undone.
// { code, scan_id, action: 'undo' }
// { code, scan_id, bookcase_id, isbn, title, author, cover_image, at, replace }
//   -> { status: 'saved' | 'used', book } | { status: 'unknown' | 'no_book' | 'undone' }
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });

    const { code, action, ...details } = await req.json().catch(() => ({}));
    const { entities } = api.asServiceRole;
    const sticker = await findSticker(entities, code);
    if (!sticker || sticker.kind === 'home') return Response.json({ status: 'unknown' });
    if (action === 'undo') {
      await undoActivation(entities, sticker, details.scan_id);
      return Response.json({ status: 'undone' });
    }
    return Response.json(await activate(entities, sticker, details, Deno.env.get('ISBN_DB_API_KEY')));
  } catch (error) {
    if (error instanceof StickerError) return Response.json({ error: error.message }, { status: error.status });
    console.error('activateSticker', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
