// Generated from functions/createLendingGroup.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { newToken, normEmail, publicEmail } from "../shared/groups.js";
import { GOAL } from "../shared/groupGoal.js";
import { canStartGroup, planUrl } from "../shared/plans.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { name, description } = await req.json();
    const cleanName = (name || "").trim();
    if (!cleanName) {
      return Response.json({ error: "Give your group a name." }, { status: 400 });
    }
    const email = normEmail(user.email);
    const allowed = await canStartGroup(api.asServiceRole.entities, email);
    if (!allowed.ok) {
      return Response.json({
        error: `The free plan includes ${allowed.limit} group you run. Shelf Plus lets you start as many as you like.`,
        upgrade: true,
        upgrade_url: planUrl()
      }, { status: 402 });
    }
    const group = await api.asServiceRole.entities.LendingGroup.create({
      name: cleanName,
      description: (description || "").trim(),
      owner_email: email,
      owner_name: user.full_name || publicEmail(email),
      goal: GOAL,
      join_token: newToken(),
      join_link_active: true,
      join_token_created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    await api.asServiceRole.entities.GroupMembership.create({
      group_id: group.id,
      group_name: group.name,
      user_email: email,
      user_name: user.full_name || publicEmail(email),
      role: "admin",
      status: "active",
      join_method: "created",
      joined_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    return Response.json({ group });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
