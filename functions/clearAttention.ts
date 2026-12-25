import { createClientFromRequest } from '../server/client.js';
import { clearedAfter } from "./shared/adminStats.ts";

// Clears things from this admin's "Needs a look", or puts them back. It only hides them:
// the borrow request, loan or message itself doesn't change, and nobody hears about it.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });

    const { keys, undo } = await req.json().catch(() => ({}));
    if (!Array.isArray(keys) || !keys.length || keys.length > 1000 || !keys.every((k) => typeof k === 'string' && k.length <= 100)) {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }
    await api.asServiceRole.entities.User.update(user.id, { admin_cleared: clearedAfter(user.admin_cleared, keys, undo === true) });
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
