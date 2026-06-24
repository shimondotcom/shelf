import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = user.email.toLowerCase();

    // Get accepted connections (both directions) — use service role so RLS doesn't filter them out
    const allConnections = await base44.asServiceRole.entities.Connection.list('-created_date', 500);
    const myConnections = allConnections.filter(c =>
      c.status === 'accepted' && (
        c.requester_email?.toLowerCase() === userEmail ||
        c.recipient_email?.toLowerCase() === userEmail
      )
    );

    if (myConnections.length === 0) {
      return Response.json({ libraries: [], books: [], friendCount: 0 });
    }

    const friendEmails = myConnections.map(c =>
      c.requester_email?.toLowerCase() === userEmail
        ? c.recipient_email?.toLowerCase()
        : c.requester_email?.toLowerCase()
    ).filter(Boolean);

    // Fetch all libraries (service role bypasses RLS)
    const allLibs = await base44.asServiceRole.entities.Library.list('-created_date', 500);
    const friendLibs = allLibs.filter(lib => friendEmails.includes(lib.owner_email?.toLowerCase()));

    if (friendLibs.length === 0) {
      return Response.json({ libraries: friendLibs, books: [], friendCount: myConnections.length });
    }

    const libIds = friendLibs.map(l => l.id);

    // Fetch books for friend libraries
    const allBooks = await base44.asServiceRole.entities.Book.list('-created_date', 500);
    const friendBooks = allBooks.filter(b => libIds.includes(b.library_id) && b.status !== 'personal');

    return Response.json({ libraries: friendLibs, books: friendBooks, friendCount: myConnections.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});