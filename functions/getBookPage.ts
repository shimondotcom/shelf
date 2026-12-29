import { createClientFromRequest } from '../server/client.js';
import { openBookPage, starOnPage } from "./shared/bookPage.ts";

// The page of books behind the link Dewey sends in WhatsApp. No sign-in: see shared/bookPage.ts
// for who can open it.
// { id, device } -> { status, name, in_group, books, has_books }
// { id, device, book_id, want } -> { status }, puts a star on one of the books or takes it off

Deno.serve(async (req) => {
  try {
    const { id, device, book_id, want } = await req.json();
    const { entities } = createClientFromRequest(req).asServiceRole;
    if (book_id) return Response.json(await starOnPage(entities, { id, device, book_id: String(book_id), want: want === true }));
    return Response.json(await openBookPage(entities, { id, device }));
  } catch (error) {
    console.error('getBookPage', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
