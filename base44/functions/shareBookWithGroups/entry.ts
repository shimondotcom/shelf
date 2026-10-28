import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { activeMembership, normEmail } from "../../shared/groups.ts";

// A book owner chooses which of their groups may see and request a book.
// Only the owner may change it, and only for groups they belong to.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, group_ids } = await req.json();
    if (!book_id) return Response.json({ error: 'Missing book_id' }, { status: 400 });

    const book = await base44.asServiceRole.entities.Book.get(book_id).catch(() => null);
    if (!book) return Response.json({ error: 'Book not found.' }, { status: 404 });

    const email = normEmail(user.email);
    const isOwner =
      normEmail(book.owner_email) === email || normEmail(book.created_by) === email || user.role === 'admin';
    if (!isOwner) {
      return Response.json({ error: 'Only the book owner can share it.' }, { status: 403 });
    }

    const ids = Array.isArray(group_ids) ? [...new Set(group_ids)] : [];
    for (const groupId of ids) {
      if (!(await activeMembership(base44, groupId, email))) {
        return Response.json({ error: 'You can only share a book with groups you belong to.' }, { status: 403 });
      }
    }

    const updated = await base44.asServiceRole.entities.Book.update(book_id, { shared_group_ids: ids });
    return Response.json({ book: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});