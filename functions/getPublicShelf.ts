import { createClientFromRequest } from '../server/client.js';
import { normEmail, publicName } from "./shared/groups.ts";
import { partnerOf, shelfName } from "./shared/household.ts";
import { publicBook, publicLibrary } from "./shared/publicShelf.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { username, locationSlug } = await req.json();
    if (!username) return Response.json({ error: 'Missing username' }, { status: 400 });

    const uname = String(username).toLowerCase();

    // Treat "null", "undefined", and empty strings (which leak in when a
    // library was created without a slug and the share link naively embedded
    // it) as "no slug" — fall back to the owner's first library so the link
    // still resolves.
    const slugRaw = locationSlug == null ? '' : String(locationSlug).trim();
    const slugLower = slugRaw.toLowerCase();
    const hasSlug = slugRaw && slugLower !== 'null' && slugLower !== 'undefined';

    // Service role: resolve the shelf owner and their books regardless of who is viewing.
    const users = await api.asServiceRole.entities.User.filter({ username: uname });
    const owner = users[0];
    if (!owner) return Response.json({ owner: null, library: null, books: [] });

    // Find the owner's libraries (matched by username on the library, or by owner email).
    const allLibs = await api.asServiceRole.entities.Library.filter({ owner_email: owner.email });
    let libraries = allLibs;

    let library = null;
    if (hasSlug) {
      library = libraries.find((l) => l.slug === slugRaw) || null;
    } else if (slugLower === 'null' || slugLower === 'undefined') {
      // The share link embedded a missing slug (library created without one).
      // Pick the owner's library that actually has no slug so the right shelf
      // shows even for these broken links.
      library = libraries.find((l) => !l.slug || l.slug === '') || null;
    } else {
      // No slug segment at all (the simple /shelf/:username form) — first library.
      library = libraries[0] || null;
    }

    const shownOwner = { full_name: publicName(owner.full_name, owner.username), username: owner.username };
    if (!library) {
      return Response.json({ owner: shownOwner, library: null, books: [] });
    }

    // A shared shelf (shared/household.ts): the main one shows the books of both, under both names.
    const partner = library === libraries[0] ? await partnerOf(api.asServiceRole.entities, owner.email) : null;
    const theirs = partner ? await api.asServiceRole.entities.Library.filter({ owner_email: partner }) : [];
    if (partner) {
      const people = await api.asServiceRole.entities.User.filter({ email: { $in: [normEmail(owner.email), partner] } });
      shownOwner.full_name = shelfName(new Map([[normEmail(owner.email), partner]]), (e) => people.find((u) => normEmail(u.email) === e)?.full_name || '', owner.email) || shownOwner.full_name;
    }
    const books = await api.asServiceRole.entities.Book.filter({ library_id: { $in: [library.id, ...theirs.map((l) => l.id)] } });
    // Only show shareable books (hide personal-only ones).
    const visible = books.filter((b) => b.status !== 'personal');

    return Response.json({
      owner: shownOwner,
      library: { ...publicLibrary(library), ...(partner && { owner_name: shownOwner.full_name }) },
      books: visible.map(publicBook),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});