// Generated from functions/countVideo.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { countOpened } from "../shared/video.js";
var stdin_default = (async (req) => {
  try {
    await countOpened(createClientFromRequest(req).asServiceRole.entities);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("countVideo", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
