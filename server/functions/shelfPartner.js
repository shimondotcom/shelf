// Generated from functions/shelfPartner.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { answerPartner, cancelInvite, invitePartner, sharingStatus, stopSharing } from "../shared/sharing.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { action = "status", id } = await req.json();
    const { entities } = api.asServiceRole;
    let done = {};
    if (action === "invite") done = await invitePartner(api, user, String(id || ""));
    else if (action === "accept" || action === "decline") done = await answerPartner(api, user, String(id || ""), action === "accept");
    else if (action === "cancel") done = await cancelInvite(entities, user);
    else if (action === "stop") done = await stopSharing(api, user);
    else if (action !== "status") return Response.json({ error: "Something went wrong. Please try again." }, { status: 400 });
    if (done.error) return Response.json({ error: done.error }, { status: done.status });
    return Response.json({ ...await sharingStatus(entities, user), ...action !== "status" && { result: done.status, name: done.name } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
