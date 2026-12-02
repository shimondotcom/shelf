// Replacement for the browser's base44.integrations.Core.SendEmail.
// Only lets a signed-in owner email someone who currently borrows one of their books.
import { createClientFromRequest } from '../base44.js';

export default async (req) => {
  const base44 = createClientFromRequest(req);
  const me = await base44.auth.me();
  if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const { to, subject, body, from_name } = await req.json();
  if (!to || !subject) return Response.json({ error: 'to and subject are required' }, { status: 400 });
  const owned = await base44.asServiceRole.entities.Book.filter({ owner_email: me.email, borrower_email: to }, null, 1);
  if (!owned.length && me.role !== 'admin') {
    return Response.json({ error: 'You can only email people who are borrowing your books' }, { status: 403 });
  }
  const result = await base44.asServiceRole.integrations.Core.SendEmail({ to, subject, body, from_name });
  return Response.json(result);
};
