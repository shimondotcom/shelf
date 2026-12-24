// Replacement for api.auth.deleteMe(): removes the caller's login and profile row.
import { createClientFromRequest, admin } from '../client.js';

export default async (req) => {
  const api = createClientFromRequest(req);
  const me = await api.auth.me();
  if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (me.auth_user_id) await admin.auth.admin.deleteUser(me.auth_user_id);
  for (const name of ['WhatsappContact', 'WhatsappAlert', 'DeweyEvent']) await api.asServiceRole.entities[name].deleteMany({ user_email: me.email.toLowerCase() });
  await api.asServiceRole.entities.User.delete(me.id);
  return Response.json({ deleted: true });
};
