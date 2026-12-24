// Generated from functions/rateBook.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { rateBook } from "../shared/history.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { loan_id, rating } = await req.json();
    const { status, ...result } = await rateBook(api.asServiceRole.entities, user.email, loan_id, rating);
    return Response.json(result, { status: status || 200 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
