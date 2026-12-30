import { neighborhoodList } from "../../lib/neighborhoodList.js";
import { cityOf, metersApart } from "./area.ts";
import { namesOf, shapeOf } from "./osmShapes.ts";

// The line around a neighborhood, for the map of shelves (Shimon, 30 December 2026: "ideally you
// would draw a dash line around any neighborhood"). The lines are OpenStreetMap's, while the names come
// from Google, which spells some its own way. Mapbox and Google give only a neighborhood's middle.
//   - those around Tel Aviv, and a few more, are there from the start (scripts/neighborhoods.mjs)
//   - any other, anywhere, is looked up once, when someone starts sharing there (the area-outlines
//     job), and kept in area_outlines. Without a line there, the map draws a circle.
// Only the neighborhood's middle is sent, and nothing about who asked for it.

const REACH = 1500; // metres from the middle Google gives, which is rounded, to the middle of the line
const BIGGEST = 3e7; // square metres: Kreuzberg in Berlin is 10 km²

const plain = (name) => String(name || "").normalize("NFKD").toLowerCase()
  .replace(/^(the|neighborhood of|שכונת)\s+/, "").replace(/[^\p{L}\p{N}]/gu, "")
  .replace(/tz|ts/g, "z").replace(/q/g, "k").replace(/ch|kh/g, "h").replace(/w/g, "v").replace(/(.)\1+/g, "$1");
const nameOf = (place) => plain(place.name.split(", ")[0]);
export const isTown = (area) => cityOf(area) === area;
const keyOf = (place) => `${place.lat},${place.lng}`;

const known = neighborhoodList.map(({ id, names, line }) => {
  const [lngs, lats] = [0, 1].map((i) => line.map((p) => p[i]));
  const middle = (n) => (Math.min(...n) + Math.max(...n)) / 2;
  return { id, names: new Set(names.map(plain)), line, lat: middle(lats), lng: middle(lngs) };
});

// { name: "Kerem HaTeimanim, Tel Aviv-Yafo", lat, lng } -> { id, line: [[lng, lat], …] } or null
export function outlineOf(place) {
  if (isTown(place.name)) return null;
  const name = nameOf(place);
  const [found] = known.filter((n) => n.names.has(name)).map((n) => ({ n, away: metersApart(n, place) }))
    .filter((x) => x.away <= REACH).sort((a, b) => a.away - b.away);
  return found ? { id: found.n.id, line: found.n.line } : null;
}

// -> a function like outlineOf that also knows the lines looked up before. Without them there are circles.
export async function allOutlines(entities) {
  const rows = await entities.AreaOutline.list(null, 5000).catch((e) => { console.error("area outlines", e.message); return []; });
  const kept = new Map(rows.filter((r) => r.line).map((r) => [r.id, { id: r.osm_id, line: r.line }]));
  return (place) => outlineOf(place) || (!isTown(place.name) && kept.get(keyOf(place))) || null;
}

// Asks for little time and memory: when this shared server is busy, it turns away the big ones first.
async function overpass(query) {
  const res = await fetch("https://overpass.private.coffee/api/interpreter", {
    method: "POST", headers: { "User-Agent": "Shelf (open-source book lending app; https://shelf.is)" },
    body: new URLSearchParams({ data: `[out:json][timeout:20][maxsize:67108864];${query}` }), signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`OpenStreetMap lookup answered ${res.status}`);
  const data = await res.json();
  if (data.remark) throw new Error(data.remark); // it gave up halfway
  return data.elements;
}

const PLACES = `["name"]["place"~"^(neighbourhood|suburb|quarter|borough)$"]`;
const KINDS = ["way" + PLACES, "relation" + PLACES, `relation["name"]["boundary"="administrative"]["admin_level"~"^(9|10|11)$"]`, `way["name"]["landuse"="residential"]`];
const EDGE = 0.003; // degrees, about 300 metres, because the middle is rounded

// Looks a neighborhood up on OpenStreetMap -> { osm_id, line } or null when it has no line there.
export async function lookUpOutline(place) {
  const near = `(around:2500,${place.lat},${place.lng})`;
  const name = nameOf(place);
  const size = ({ minlat, maxlat, minlon, maxlon }) => (maxlat - minlat) * (maxlon - minlon);
  const holds = (b) => b && place.lat > b.minlat - EDGE && place.lat < b.maxlat + EDGE && place.lng > b.minlon - EDGE && place.lng < b.maxlon + EDGE;
  // First only names and sizes: the line around a country can come up too.
  const fits = (await overpass(`(${KINDS.map((k) => `${k}${near};`).join("")});out tags bb;`))
    .filter((e) => holds(e.bounds) && size(e.bounds) < 0.02 && namesOf(e.tags).some((n) => plain(n) === name))
    .sort((a, b) => (b.tags.place ? 1 : 0) - (a.tags.place ? 1 : 0) || size(b.bounds) - size(a.bounds)).slice(0, 3);
  if (!fits.length) return null;
  const shapes = await overpass(`(${fits.map((e) => `${e.type}(${e.id});`).join("")});out geom;`);
  for (const { type, id } of fits) {
    const e = shapes.find((s) => s.type === type && s.id === id);
    const line = e && shapeOf(e, BIGGEST);
    if (line) return { osm_id: `${type[0]}${id}`, line };
  }
  return null;
}

// Of the places people share from, those without an answer yet. After many tries, only every few hours.
const TRIES = 20;
const LATER = 6 * 3600 * 1000;
export async function missingOutlines(entities, places, now = Date.now()) {
  const rows = new Map((await entities.AreaOutline.list(null, 5000)).map((r) => [r.id, r]));
  const wanted = new Map(places.filter((p) => !isTown(p.name) && !outlineOf(p)).map((p) => [keyOf(p), p]));
  return [...wanted].map(([id, place]) => ({ id, place, row: rows.get(id) }))
    .filter(({ row }) => !row || (!row.looked_at && (row.tries < TRIES || now - Date.parse(row.updated_date) > LATER)));
}
