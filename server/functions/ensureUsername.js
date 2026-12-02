// Ported from base44/functions/ensureUsername/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
function slugify(str) {
  return String(str || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
}
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.username) return Response.json({ username: user.username });
    let base = slugify(user.full_name) || slugify((user.email || "").split("@")[0]) || "reader";
    const allUsers = await base44.asServiceRole.entities.User.list("-created_date", 1e3);
    const taken = new Set(allUsers.map((u) => (u.username || "").toLowerCase()).filter(Boolean));
    let candidate = base;
    while (taken.has(candidate)) {
      candidate = base + Math.random().toString(36).substring(2, 5);
    }
    await base44.auth.updateMe({ username: candidate });
    return Response.json({ username: candidate });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
