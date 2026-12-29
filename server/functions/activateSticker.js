// Generated from functions/activateSticker.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { activate, findSticker, StickerError, undoActivation } from "../shared/stickers.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Admins only" }, { status: 403 });
    const { code, action, ...details } = await req.json().catch(() => ({}));
    const { entities } = api.asServiceRole;
    const sticker = await findSticker(entities, code);
    if (!sticker || sticker.kind === "home") return Response.json({ status: "unknown" });
    if (action === "undo") {
      await undoActivation(entities, sticker, details.scan_id);
      return Response.json({ status: "undone" });
    }
    return Response.json(await activate(entities, sticker, details, Deno.env.get("ISBN_DB_API_KEY")));
  } catch (error) {
    if (error instanceof StickerError) return Response.json({ error: error.message }, { status: error.status });
    console.error("activateSticker", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
