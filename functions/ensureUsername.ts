import { createClientFromRequest } from '../server/client.js';

function slugify(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Already has one — nothing to do.
    if (user.username) return Response.json({ username: user.username });

    // Build a base from name or email local-part.
    let base = slugify(user.full_name) || slugify((user.email || '').split('@')[0]) || 'reader';

    // Ensure uniqueness across users (service role to scan all).
    const allUsers = await api.asServiceRole.entities.User.list('-created_date', 1000);
    const taken = new Set(allUsers.map((u) => (u.username || '').toLowerCase()).filter(Boolean));

    let candidate = base;
    while (taken.has(candidate)) {
      candidate = base + Math.random().toString(36).substring(2, 5);
    }

    await api.auth.updateMe({ username: candidate });
    return Response.json({ username: candidate });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});