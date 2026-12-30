// Generated from functions/findAreaOutlines.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { sharedShelves } from "../shared/nearby.js";
import { lookUpOutline, missingOutlines } from "../shared/outlines.js";
const LONGEST = 2 * 60 * 1e3;
var stdin_default = (async (req) => {
  try {
    const { entities } = createClientFromRequest(req).asServiceRole;
    const start = Date.now();
    let found = 0, none = 0, failed = 0;
    for (const { id, place, row } of await missingOutlines(entities, (await sharedShelves(entities)).map((s) => s.place))) {
      if (Date.now() - start > LONGEST) break;
      const save = (values) => row ? entities.AreaOutline.update(id, values) : entities.AreaOutline.create({ id, area: place.name, lat: place.lat, lng: place.lng, ...values });
      try {
        const shape = await lookUpOutline(place);
        await save({ ...shape, looked_at: (/* @__PURE__ */ new Date()).toISOString() });
        if (shape) found++;
        else none++;
      } catch (e) {
        console.error("area outline", e.message);
        await save({ tries: (row?.tries || 0) + 1 });
        failed++;
        break;
      }
    }
    return Response.json({ found, none, failed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
