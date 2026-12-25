import { createClientFromRequest } from '../server/client.js';

Deno.serve(async (req) => {
  try {
    // Google charges for these.
    const user = await createClientFromRequest(req).auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { input } = await req.json();
    if (!input) return Response.json({ predictions: [] });

    // Towns and neighborhoods, no streets.
    const apiKey = Deno.env.get('GOOGLE_MAPS_API_KEY');
    const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&types=${encodeURIComponent('(regions)')}&key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json();

    const predictions = (data.predictions || []).map(p => ({
      description: p.description,
      place_id: p.place_id,
    }));

    return Response.json({ predictions });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});