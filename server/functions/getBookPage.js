// Generated from functions/getBookPage.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { openBookPage } from "../shared/bookPage.js";
var stdin_default = (async (req) => {
  try {
    const { id, device } = await req.json();
    const api = createClientFromRequest(req);
    return Response.json(await openBookPage(api.asServiceRole.entities, { id, device }));
  } catch (error) {
    console.error("getBookPage", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
