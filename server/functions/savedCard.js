// Generated from functions/savedCard.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { depositsEnabled } from "../shared/deposits.js";
import { cardView, finishProfileCard, removeCard, savedCard, startProfileCard, usualDeposits } from "../shared/savedCards.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (!depositsEnabled()) return Response.json({ enabled: false, card: null });
    const { action = "get", session_id } = await req.json().catch(() => ({}));
    const { entities } = api.asServiceRole;
    if (action === "start") return Response.json({ url: await startProfileCard(api, user) });
    if (action === "finish" && session_id) await finishProfileCard(api, session_id, user.email);
    if (action === "remove") {
      const { in_use } = await removeCard(entities, user.email);
      if (in_use) return Response.json({ error: "A deposit still needs this card.", in_use }, { status: 409 });
    }
    return Response.json({ enabled: true, card: cardView(await savedCard(entities, user.email)), usual: usualDeposits() });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
