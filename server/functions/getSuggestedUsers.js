// Generated from functions/getSuggestedUsers.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { personName, publicEmail } from "../shared/groups.js";
import { waiting } from "../shared/inviteOnly.js";
const MAX_RESULTS = 50;
const slugify = (str) => String(str || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const me = await api.auth.me();
    if (!me) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const myEmail = (me.email || "").toLowerCase();
    const [allUsers, allConnections] = await Promise.all([
      api.asServiceRole.entities.User.list("-created_date", 500),
      api.asServiceRole.entities.Connection.list("-created_date", 1e3)
    ]);
    const myAcceptedFriends = /* @__PURE__ */ new Set();
    const myAllContacts = /* @__PURE__ */ new Set();
    for (const c of allConnections) {
      const r = (c.requester_email || "").toLowerCase();
      const p = (c.recipient_email || "").toLowerCase();
      if (r === myEmail) {
        myAllContacts.add(p);
        if (c.status === "accepted") myAcceptedFriends.add(p);
      } else if (p === myEmail) {
        myAllContacts.add(r);
        if (c.status === "accepted") myAcceptedFriends.add(r);
      }
    }
    const friendsByEmail = /* @__PURE__ */ new Map();
    for (const c of allConnections) {
      if (c.status !== "accepted") continue;
      const r = (c.requester_email || "").toLowerCase();
      const p = (c.recipient_email || "").toLowerCase();
      if (!r || !p) continue;
      if (!friendsByEmail.has(r)) friendsByEmail.set(r, /* @__PURE__ */ new Set());
      if (!friendsByEmail.has(p)) friendsByEmail.set(p, /* @__PURE__ */ new Set());
      friendsByEmail.get(r).add(p);
      friendsByEmail.get(p).add(r);
    }
    const nameByEmail = /* @__PURE__ */ new Map();
    for (const u of allUsers) {
      const e = (u.email || "").toLowerCase();
      if (e) nameByEmail.set(e, personName(u.full_name, u.email).split("@")[0]);
    }
    const candidates = [];
    for (const u of allUsers) {
      const email = (u.email || "").toLowerCase();
      if (!email) continue;
      if (email === myEmail || waiting(u)) continue;
      if (myAllContacts.has(email)) continue;
      const theirFriends = friendsByEmail.get(email) || /* @__PURE__ */ new Set();
      const mutuals = [...theirFriends].filter((f) => myAcceptedFriends.has(f));
      if (mutuals.length === 0) continue;
      candidates.push({ user: u, mutuals, mutualCount: mutuals.length });
    }
    candidates.sort((a, b) => {
      if (b.mutualCount !== a.mutualCount) return b.mutualCount - a.mutualCount;
      return new Date(b.user.created_date || 0) - new Date(a.user.created_date || 0);
    });
    const top = candidates.slice(0, MAX_RESULTS);
    const taken = new Set(
      allUsers.map((u) => (u.username || "").toLowerCase()).filter(Boolean)
    );
    for (const { user } of top) {
      if (user.username) continue;
      let base = slugify(user.full_name) || slugify((publicEmail(user.email) || "").split("@")[0]) || "reader";
      let candidate = base;
      while (taken.has(candidate)) {
        candidate = base + Math.random().toString(36).substring(2, 5);
      }
      taken.add(candidate);
      try {
        await api.asServiceRole.entities.User.update(user.id, { username: candidate });
        user.username = candidate;
      } catch (e) {
      }
    }
    const suggested = top.map(({ user, mutuals, mutualCount }) => ({
      id: user.id,
      username: user.username || null,
      full_name: personName(user.full_name, user.email).split("@")[0],
      mutual_name: mutuals[0] ? nameByEmail.get(mutuals[0]) || "a friend" : null,
      mutual_count: mutualCount,
      is_friend_of_friend: mutualCount > 0
    }));
    return Response.json({ suggested });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
