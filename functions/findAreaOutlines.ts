import { createClientFromRequest } from '../server/client.js';
import { sharedShelves } from "./shared/nearby.ts";
import { lookUpOutline, missingOutlines } from "./shared/outlines.ts";

const LONGEST = 2 * 60 * 1000; // no new lookup after this: the job may run for five minutes

// Every 5 minutes: looks up the line around each neighborhood someone started sharing in, once
// (shared/outlines.ts). One at a time. Until it's found the map shows a circle.
Deno.serve(async (req) => {
  try {
    const { entities } = createClientFromRequest(req).asServiceRole;
    const start = Date.now();
    let found = 0, none = 0, failed = 0;
    for (const { id, place, row } of await missingOutlines(entities, (await sharedShelves(entities)).map((s) => s.place))) {
      if (Date.now() - start > LONGEST) break;
      const save = (values) => (row ? entities.AreaOutline.update(id, values) : entities.AreaOutline.create({ id, area: place.name, lat: place.lat, lng: place.lng, ...values }));
      try {
        const shape = await lookUpOutline(place);
        await save({ ...shape, looked_at: new Date().toISOString() });
        if (shape) found++; else none++;
      } catch (e) {
        console.error('area outline', e.message);
        await save({ tries: (row?.tries || 0) + 1 });
        failed++;
        break; // that shared server is often too busy: the next run tries again
      }
    }
    return Response.json({ found, none, failed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
