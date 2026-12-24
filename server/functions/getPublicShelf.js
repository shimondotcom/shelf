// Generated from functions/getPublicShelf.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { publicName } from "../shared/groups.js";
import { publicBook, publicLibrary } from "../shared/publicShelf.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { username, locationSlug } = await req.json();
    if (!username) return Response.json({ error: "Missing username" }, { status: 400 });
    const uname = String(username).toLowerCase();
    const slugRaw = locationSlug == null ? "" : String(locationSlug).trim();
    const slugLower = slugRaw.toLowerCase();
    const hasSlug = slugRaw && slugLower !== "null" && slugLower !== "undefined";
    const users = await api.asServiceRole.entities.User.filter({ username: uname });
    const owner = users[0];
    if (!owner) return Response.json({ owner: null, library: null, books: [] });
    const allLibs = await api.asServiceRole.entities.Library.filter({ owner_email: owner.email });
    let libraries = allLibs;
    let library = null;
    if (hasSlug) {
      library = libraries.find((l) => l.slug === slugRaw) || null;
    } else if (slugLower === "null" || slugLower === "undefined") {
      library = libraries.find((l) => !l.slug || l.slug === "") || null;
    } else {
      library = libraries[0] || null;
    }
    const shownOwner = { full_name: publicName(owner.full_name, owner.username), username: owner.username };
    if (!library) {
      return Response.json({ owner: shownOwner, library: null, books: [] });
    }
    const books = await api.asServiceRole.entities.Book.filter({ library_id: library.id });
    const visible = books.filter((b) => b.status !== "personal");
    return Response.json({
      owner: shownOwner,
      library: publicLibrary(library),
      books: visible.map(publicBook)
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
