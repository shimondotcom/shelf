import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const { input } = await req.json();
    if (!input) return Response.json({ predictions: [] });

    const apiKey = Deno.env.get('GOOGLE_MAPS_API_KEY');
    const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&types=geocode&key=${apiKey}`;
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