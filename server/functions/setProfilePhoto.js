// Generated from functions/setProfilePhoto.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { setProfilePhoto } from "../shared/profilePhoto.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { file_url } = await req.json();
    const { status, ...result } = await setProfilePhoto(api.asServiceRole.entities, admin.storage.from("covers"), user, file_url || null);
    return Response.json(result, { status: status || 200 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
