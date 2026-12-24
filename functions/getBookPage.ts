import { createClientFromRequest } from '../server/client.js';
import { openBookPage } from "./shared/bookPage.ts";

// The covers behind the link Dewey sends in WhatsApp. No sign-in: see shared/bookPage.ts
// for who can open it.
// { id, device } -> { status, name, books }
Deno.serve(async (req) => {
  try {
    const { id, device } = await req.json();
    const api = createClientFromRequest(req);
    return Response.json(await openBookPage(api.asServiceRole.entities, { id, device }));
  } catch (error) {
    console.error('getBookPage', error);
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
});
