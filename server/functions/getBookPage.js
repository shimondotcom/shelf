// Generated from functions/getBookPage.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { openBookPage, pickBooks, starOnPage } from "../shared/bookPage.js";
const LANGS = ["en", "he", "ar", "es", "fr", "de", "hi", "pt", "zh"];
var stdin_default = (async (req) => {
  try {
    const { id, device, lang: asked, pick, book_id, want } = await req.json();
    const { entities } = createClientFromRequest(req).asServiceRole;
    const lang = LANGS.includes(asked) ? asked : "en";
    if (book_id) return Response.json(await starOnPage(entities, { id, device, book_id: String(book_id), want: want === true }));
    if (pick) {
      const { choosePicks } = await import("../agent/pagePicks.js");
      return Response.json(await pickBooks(entities, { id, device, lang }, choosePicks));
    }
    return Response.json(await openBookPage(entities, { id, device, lang }));
  } catch (error) {
    console.error("getBookPage", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
