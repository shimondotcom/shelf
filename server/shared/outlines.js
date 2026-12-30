import { neighborhoodList } from "../../lib/neighborhoodList.js";
import { cityOf, metersApart } from "./area.js";
const REACH = 1500;
const plain = (name) => String(name || "").normalize("NFKD").toLowerCase().replace(/^(the|neighborhood of|שכונת)\s+/, "").replace(/[^\p{L}\p{N}]/gu, "").replace(/tz|ts/g, "z").replace(/q/g, "k").replace(/ch|kh/g, "h").replace(/w/g, "v").replace(/(.)\1+/g, "$1");
const known = neighborhoodList.map(({ id, names, line }) => {
  const [lngs, lats] = [0, 1].map((i) => line.map((p) => p[i]));
  const middle = (n) => (Math.min(...n) + Math.max(...n)) / 2;
  return { id, names: new Set(names.map(plain)), line, lat: middle(lats), lng: middle(lngs) };
});
function outlineOf(place) {
  if (cityOf(place.name) === place.name) return null;
  const name = plain(place.name.split(", ")[0]);
  const [found] = known.filter((n) => n.names.has(name)).map((n) => ({ n, away: metersApart(n, place) })).filter((x) => x.away <= REACH).sort((a, b) => a.away - b.away);
  return found ? { id: found.n.id, line: found.n.line } : null;
}
export {
  outlineOf
};
