// Generated from functions/checkInvite.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { letInByEmail, stillWaiting, waiting } from "../shared/inviteOnly.js";
import { joinByCode, readJoinCode } from "../shared/invites.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const entities = api.asServiceRole.entities;
    if (!waiting(user)) return Response.json({ in: true });
    const { code } = await req.json();
    if (!code) return Response.json({ in: await letInByEmail(entities, user) });
    const text = String(code).slice(0, 2e3);
    const found = text.match(/\/join\/([a-z0-9]{8})(?![a-z0-9])/i)?.[1].toUpperCase() || readJoinCode(text) || readJoinCode(`Join ${text.trim()}`);
    const r = found ? await joinByCode(entities, user, found) : { kind: "invalid" };
    return Response.json({ in: !await stillWaiting(entities, user), reason: r.kind, name: r.name || "" });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
