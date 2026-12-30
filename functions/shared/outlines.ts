import { neighborhoodList } from "../../lib/neighborhoodList.js";
import { cityOf, metersApart } from "./area.ts";

// The line around a neighborhood, for the map of shelves (Shimon, 30 December 2026: "ideally you
// would draw a dash line around any neighborhood"). The lines are OpenStreetMap's
// (scripts/neighborhoods.mjs), while the names come from Google, which spells Hebrew ones its own way.

const REACH = 1500; // metres from the middle Google gives, which is rounded, to the middle of the line

const plain = (name) => String(name || "").normalize("NFKD").toLowerCase()
  .replace(/^(the|neighborhood of|שכונת)\s+/, "").replace(/[^\p{L}\p{N}]/gu, "")
  .replace(/tz|ts/g, "z").replace(/q/g, "k").replace(/ch|kh/g, "h").replace(/w/g, "v").replace(/(.)\1+/g, "$1");

const known = neighborhoodList.map(({ id, names, line }) => {
  const [lngs, lats] = [0, 1].map((i) => line.map((p) => p[i]));
  const middle = (n) => (Math.min(...n) + Math.max(...n)) / 2;
  return { id, names: new Set(names.map(plain)), line, lat: middle(lats), lng: middle(lngs) };
});

// { name: "Kerem HaTeimanim, Tel Aviv-Yafo", lat, lng } -> { id, line: [[lng, lat], …] } or null
export function outlineOf(place) {
  if (cityOf(place.name) === place.name) return null; // a whole town
  const name = plain(place.name.split(", ")[0]);
  const [found] = known.filter((n) => n.names.has(name)).map((n) => ({ n, away: metersApart(n, place) }))
    .filter((x) => x.away <= REACH).sort((a, b) => a.away - b.away);
  return found ? { id: found.n.id, line: found.n.line } : null;
}
