// Generated from functions/publicGroups.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { joinPublicGroup, publicGroups } from "../shared/publicGroups.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { entities } = api.asServiceRole;
    const { action = "list", group_id } = await req.json();
    if (action === "join") {
      const r = await joinPublicGroup(entities, user, String(group_id || ""));
      if (r.kind !== "group") return Response.json({ error: "This group is not accepting new members right now." }, { status: 403 });
      return Response.json({ group_id: r.id });
    }
    return Response.json({ groups: await publicGroups(entities, user) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
