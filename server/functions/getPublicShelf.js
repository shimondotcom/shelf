// Ported from base44/functions/getPublicShelf/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { username, locationSlug } = await req.json();
    if (!username) return Response.json({ error: "Missing username" }, { status: 400 });
    const uname = String(username).toLowerCase();
    const slugRaw = locationSlug == null ? "" : String(locationSlug).trim();
    const slugLower = slugRaw.toLowerCase();
    const hasSlug = slugRaw && slugLower !== "null" && slugLower !== "undefined";
    const users = await base44.asServiceRole.entities.User.filter({ username: uname });
    const owner = users[0];
    if (!owner) return Response.json({ owner: null, library: null, books: [] });
    const allLibs = await base44.asServiceRole.entities.Library.filter({ owner_email: owner.email });
    let libraries = allLibs;
    let library = null;
    if (hasSlug) {
      library = libraries.find((l) => l.slug === slugRaw) || null;
    } else if (slugLower === "null" || slugLower === "undefined") {
      library = libraries.find((l) => !l.slug || l.slug === "") || null;
    } else {
      library = libraries[0] || null;
    }
    if (!library) {
      return Response.json({ owner: { full_name: owner.full_name, email: owner.email, username: owner.username }, library: null, books: [] });
    }
    const books = await base44.asServiceRole.entities.Book.filter({ library_id: library.id });
    const visible = books.filter((b) => b.status !== "personal");
    return Response.json({
      owner: { full_name: owner.full_name, email: owner.email, username: owner.username },
      library,
      books: visible
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
