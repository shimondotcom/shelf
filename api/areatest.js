import '../server/client.js';
import { findArea } from '../server/shared/area.js';
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'preview') return res.status(404).end();
  const types = 'neighborhood|sublocality|locality|postal_town|administrative_area_level_3';
  const out = {};
  for (const [input, language] of [['kerem ha', 'en'], ['כרם הת', 'iw'], ['kerem', 'en'], ['florentin', 'en'], ['baka', 'en'], ['raanana', 'en'], ['dizengoff 100', 'en'], ['park slo', 'en']]) {
    const q = new URLSearchParams({ input, types, language, location: '32,35', radius: '100000', key: process.env.GOOGLE_MAPS_API_KEY });
    const d = await (await fetch(`https://maps.googleapis.com/maps/api/place/autocomplete/json?${q}`)).json();
    out[input] = [d.status, ...(d.predictions || []).map((p) => p.description)];
  }
  for (const place of ['Kerem HaTeimanim, Tel Aviv-Yafo, Israel', 'Dizengoff 100, Tel Aviv', "Ahuza 100, Ra'anana", 'Emek Refaim 20, Jerusalem']) out[place] = await findArea({ place }).catch((e) => e.message);
  res.json(out);
}
