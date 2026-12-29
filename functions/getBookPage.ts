import { createClientFromRequest } from '../server/client.js';
import { openBookPage, pickBooks, starOnPage } from "./shared/bookPage.ts";

// The page of books behind the link Dewey sends in WhatsApp. No sign-in: see shared/bookPage.ts
// for who can open it.
// { id, device, lang } -> { status, name, books, picks, has_books }
// { id, device, lang, pick: true } -> { status, picks }, chosen by the model the first time
// { id, device, book_id, want } -> { status }, puts a star on one of the books or takes it off
const LANGS = ['en', 'he', 'ar', 'es', 'fr', 'de', 'hi', 'pt', 'zh'];

Deno.serve(async (req) => {
  try {
    const { id, device, lang: asked, pick, book_id, want } = await req.json();
    const { entities } = createClientFromRequest(req).asServiceRole;
    const lang = LANGS.includes(asked) ? asked : 'en';
    if (book_id) return Response.json(await starOnPage(entities, { id, device, book_id: String(book_id), want: want === true }));
    if (pick) {
      const { choosePicks } = await import('../server/agent/pagePicks.js');
      return Response.json(await pickBooks(entities, { id, device, lang }, choosePicks));
    }
    return Response.json(await openBookPage(entities, { id, device, lang }));
  } catch (error) {
    console.error('getBookPage', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
