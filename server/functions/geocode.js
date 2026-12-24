// Generated from functions/geocode.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
var stdin_default = (async (req) => {
  try {
    const user = await createClientFromRequest(req).auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { address } = await req.json();
    if (!address) return Response.json({ error: "Address is required" }, { status: 400 });
    const apiKey = Deno.env.get("GOOGLE_MAPS_API_KEY");
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status !== "OK" || !data.results[0]) {
      return Response.json({ lat: null, lng: null, found: false });
    }
    const { lat, lng } = data.results[0].geometry.location;
    return Response.json({ lat, lng, found: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
