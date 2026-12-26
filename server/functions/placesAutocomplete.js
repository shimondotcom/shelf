// Generated from functions/placesAutocomplete.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { ownPlace } from "../shared/area.js";
import { userLang } from "../shared/emailLanguage.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { input } = await req.json();
    if (typeof input !== "string" || !input.trim()) return Response.json({ predictions: [] });
    const mine = ownPlace(await api.asServiceRole.entities.Library.filter({ owner_email: user.email }, "created_date"));
    const [lat, lng] = ["latitude", "longitude"].map((k) => parseFloat(req.headers.get(`x-vercel-ip-${k}`) || ""));
    const around = mine ? { location: `${mine.lat},${mine.lng}`, radius: "30000" } : Number.isFinite(lat) && Number.isFinite(lng) ? { location: `${Math.round(lat)},${Math.round(lng)}`, radius: "100000" } : {};
    const types = "neighborhood|sublocality|locality|postal_town|administrative_area_level_3";
    const query = new URLSearchParams({ input: input.trim().slice(0, 200), types, language: userLang(user), ...around, key: Deno.env.get("GOOGLE_MAPS_API_KEY") || "" });
    const res = await fetch(`https://maps.googleapis.com/maps/api/place/autocomplete/json?${query}`);
    const data = await res.json();
    if (!["OK", "ZERO_RESULTS"].includes(data.status)) console.error("placesAutocomplete", data.status);
    const predictions = (data.predictions || []).map((p) => ({
      description: p.description,
      place_id: p.place_id
    }));
    return Response.json({ predictions });
  } catch (error) {
    console.error("placesAutocomplete", error.message);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
