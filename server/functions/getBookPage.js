// Generated from functions/getBookPage.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { openBookPage, starOnPage } from "../shared/bookPage.js";
var stdin_default = (async (req) => {
  try {
    const { id, device, book_id, want } = await req.json();
    const { entities } = createClientFromRequest(req).asServiceRole;
    if (book_id) return Response.json(await starOnPage(entities, { id, device, book_id: String(book_id), want: want === true }));
    return Response.json(await openBookPage(entities, { id, device }));
  } catch (error) {
    console.error("getBookPage", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
