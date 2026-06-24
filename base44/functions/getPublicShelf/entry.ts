import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { username, locationSlug } = await req.json();
    if (!username) return Response.json({ error: 'Missing username' }, { status: 400 });

    const uname = String(username).toLowerCase();

    // Service role: resolve the shelf owner and their books regardless of who is viewing.
    const users = await base44.asServiceRole.entities.User.filter({ username: uname });
    const owner = users[0];
    if (!owner) return Response.json({ owner: null, library: null, books: [] });

    // Find the owner's libraries (matched by username on the library, or by owner email).
    const allLibs = await base44.asServiceRole.entities.Library.filter({ owner_email: owner.email });
    let libraries = allLibs;

    let library = null;
    if (locationSlug) {
      library = libraries.find((l) => l.slug === locationSlug) || null;
    } else {
      library = libraries[0] || null;
    }

    if (!library) {
      return Response.json({ owner: { full_name: owner.full_name, email: owner.email, username: owner.username }, library: null, books: [] });
    }

    const books = await base44.asServiceRole.entities.Book.filter({ library_id: library.id });
    // Only show shareable books (hide personal-only ones).
    const visible = books.filter((b) => b.status !== 'personal');

    return Response.json({
      owner: { full_name: owner.full_name, email: owner.email, username: owner.username },
      library,
      books: visible,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});