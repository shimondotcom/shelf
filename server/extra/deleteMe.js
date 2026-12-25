// Replacement for api.auth.deleteMe(): removes the caller's login and profile row.
import { createClientFromRequest, admin } from '../client.js';
import { deletePhotoFile } from '../shared/profilePhoto.js';

export default async (req) => {
  const api = createClientFromRequest(req);
  const me = await api.auth.me();
  if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  await deletePhotoFile(admin.storage.from('covers'), me);
  if (me.auth_user_id) await admin.auth.admin.deleteUser(me.auth_user_id);
  for (const name of ['WhatsappContact', 'WhatsappAlert', 'DeweyEvent', 'Reading', 'BookWish']) await api.asServiceRole.entities[name].deleteMany({ user_email: me.email.toLowerCase() });
  await api.asServiceRole.entities.User.delete(me.id);
  return Response.json({ deleted: true });
};
