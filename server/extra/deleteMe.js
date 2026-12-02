// Replacement for base44.auth.deleteMe(): removes the caller's login and profile row.
import { createClientFromRequest, admin } from '../base44.js';

export default async (req) => {
  const base44 = createClientFromRequest(req);
  const me = await base44.auth.me();
  if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (me.auth_user_id) await admin.auth.admin.deleteUser(me.auth_user_id);
  await base44.asServiceRole.entities.User.delete(me.id);
  return Response.json({ deleted: true });
};
