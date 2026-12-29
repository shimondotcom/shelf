// Generated from functions/getBookcases.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { allBookcases } from "../shared/bookcases.js";
let cached = null;
let cachedAt = 0;
const TTL_MS = 10 * 60 * 1e3;
var stdin_default = (async (req) => {
  try {
    if (!cached || Date.now() - cachedAt > TTL_MS) {
      cached = await allBookcases(createClientFromRequest(req));
      cachedAt = Date.now();
    }
    return Response.json({ bookcases: cached });
  } catch (error) {
    console.error("getBookcases", error);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
