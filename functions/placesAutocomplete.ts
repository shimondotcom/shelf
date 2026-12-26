import { createClientFromRequest } from '../server/client.js';
import { ownPlace } from "./shared/area.ts";
import { userLang } from "./shared/emailLanguage.ts";

// Neighborhoods and towns, no streets, while someone types where their books are. The ones around
// them come first: around the area they gave, else very roughly (a whole degree) where they
// are connected from.
Deno.serve(async (req) => {
  try {
    // Google charges for these.
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { input } = await req.json();
    if (typeof input !== 'string' || !input.trim()) return Response.json({ predictions: [] });

    const mine = ownPlace(await api.asServiceRole.entities.Library.filter({ owner_email: user.email }, 'created_date'));
    const [lat, lng] = ['latitude', 'longitude'].map((k) => parseFloat(req.headers.get(`x-vercel-ip-${k}`) || ''));
    const around = mine
      ? { location: `${mine.lat},${mine.lng}`, radius: '30000' }
      : Number.isFinite(lat) && Number.isFinite(lng) ? { location: `${Math.round(lat)},${Math.round(lng)}`, radius: '100000' } : {};

    // Not "(regions)", which has no neighborhoods.
    const types = 'neighborhood|sublocality|locality|postal_town|administrative_area_level_3';
    const query = new URLSearchParams({ input: input.trim().slice(0, 200), types, language: userLang(user), ...around, key: Deno.env.get('GOOGLE_MAPS_API_KEY') || '' });
    const res = await fetch(`https://maps.googleapis.com/maps/api/place/autocomplete/json?${query}`);
    const data = await res.json();
    if (!['OK', 'ZERO_RESULTS'].includes(data.status)) console.error('placesAutocomplete', data.status);

    const predictions = (data.predictions || []).map(p => ({
      description: p.description,
      place_id: p.place_id,
    }));

    return Response.json({ predictions });
  } catch (error) {
    console.error('placesAutocomplete', error.message);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
