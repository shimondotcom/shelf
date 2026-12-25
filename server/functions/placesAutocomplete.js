// Generated from functions/placesAutocomplete.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const user = await createClientFromRequest(req).auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { input } = await req.json();
    if (!input) return Response.json({ predictions: [] });
    const apiKey = Deno.env.get("GOOGLE_MAPS_API_KEY");
    const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&types=${encodeURIComponent("(regions)")}&key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json();
    const predictions = (data.predictions || []).map((p) => ({
      description: p.description,
      place_id: p.place_id
    }));
    return Response.json({ predictions });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
