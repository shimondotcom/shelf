// Waitlist notifications when a book becomes available. Called by the Postgres trigger
// on public.books (via pg_net -> /api/hooks/entity), never by browsers.
import { invokeFunction, admin } from '../client.js';
import { createEntities } from '../../lib/entities.js';
import { depositsEnabled, releaseForBook } from '../shared/deposits.js';

export default async (req) => {
  const { table, old: oldRow, new: row } = await req.json();
  const ran = [];
  if (table === 'books' && oldRow && row && oldRow.status !== row.status && row.status === 'available') {
    // Whichever way the owner marked it returned, the deposit is over.
    if (oldRow.status === 'checked_out' && depositsEnabled()) {
      await releaseForBook(createEntities(admin), row.id).catch((e) => console.error('releaseForBook', e.message));
      ran.push('releaseForBook');
    }
    const payload = { event: { type: 'update', entity_name: 'Book', entity_id: row.id }, data: row, old_data: oldRow, changed_fields: ['status'] };
    // "Notify waitlist when book available"
    await invokeFunction('notifyWaitlist', payload, { service: true }).catch((e) => console.error('notifyWaitlist', e.message));
    ran.push('notifyWaitlist');
    // "Notify Waitlist When Book Returned" — runs as the book's owner
    if (oldRow.status === 'checked_out' && row.owner_email) {
      await invokeFunction('notifyWaitlistNext', { book_id: row.id, library_id: row.library_id }, { actorEmail: row.owner_email })
        .catch((e) => console.error('notifyWaitlistNext', e.message));
      ran.push('notifyWaitlistNext');
    }
  }
  return Response.json({ ran });
};
