// Replaces Base44's two entity-triggered workflows. Called by the Postgres trigger
// on public.books (via pg_net -> /api/hooks/entity), never by browsers.
import { invokeFunction } from '../base44.js';

export default async (req) => {
  const { table, old: oldRow, new: row } = await req.json();
  const ran = [];
  if (table === 'books' && oldRow && row && oldRow.status !== row.status && row.status === 'available') {
    const payload = { event: { type: 'update', entity_name: 'Book', entity_id: row.id }, data: row, old_data: oldRow, changed_fields: ['status'] };
    // "Notify waitlist when book available"
    await invokeFunction('notifyWaitlist', payload, { service: true }).catch((e) => console.error('notifyWaitlist', e.message));
    ran.push('notifyWaitlist');
    // "Notify Waitlist When Book Returned" — runs as the book's owner, like the Base44 automation did
    if (oldRow.status === 'checked_out' && row.owner_email) {
      await invokeFunction('notifyWaitlistNext', { book_id: row.id, library_id: row.library_id }, { actorEmail: row.owner_email })
        .catch((e) => console.error('notifyWaitlistNext', e.message));
      ran.push('notifyWaitlistNext');
    }
  }
  return Response.json({ ran });
};
