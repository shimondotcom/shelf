// Street bookcases: what to call them, and finding them. Shared by the browser and the server
// (functions/shared/bookcases.ts), so nothing here may need either.

// The name in the reader's language when there is one: `name` is the English or only version.
const pick = (row, field, lang) => (lang === "he" ? row[`${field}_he`] || row[field] : row[field] || row[`${field}_he`]) || "";

export const cityName = (row, lang) => pick(row, "city", lang);

// Many bookcases have no name of their own, so they go by their street. "" when there's neither.
export const bookcaseName = (row, lang) =>
  pick(row, "name", lang) || pick(row, "address", lang) || pick(row, "area", lang) || cityName(row, lang);

// The rest of where it is, without repeating the name.
export function bookcasePlace(row, lang) {
  const name = bookcaseName(row, lang);
  const parts = [pick(row, "address", lang), pick(row, "area", lang), cityName(row, lang)];
  return [...new Set(parts)].filter((p) => p && p !== name).join(", ");
}

// The Hebrew hyphen is among the vowel signs, so hyphens go first.
const plain = (s) => s.toLowerCase().normalize("NFKD").replace(/[-־–'"׳״’.,]/g, " ").replace(/[\u0300-\u036f\u0591-\u05c7]/g, "").replace(/\s+/g, " ").trim();
const SEARCHED = ["name", "address", "area", "city"].flatMap((f) => [f, `${f}_he`]);

// Every word typed has to be somewhere in its name or place, in English or Hebrew.
export function searchBookcases(rows, query) {
  const words = plain(query).split(" ").filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => {
    const text = plain(SEARCHED.map((f) => row[f] || "").join(" "));
    return words.every((w) => text.includes(w));
  });
}

const rad = (deg) => (deg * Math.PI) / 180;
export function metersBetween(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

export function boundsOf(places) {
  const lngs = places.map((p) => p.lng);
  const lats = places.map((p) => p.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

// The city or neighborhood someone typed, found among the places Shelf knows, so the map can go there:
// { name, lat, lng, bounds } or null. A whole name counts before the beginning of one, a city before a
// neighborhood, and otherwise the one with the most shelves.
const ACROSS = 12000; // metres: something filed under the wrong city doesn't stretch the map
const middle = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];
export function placeIn(rows, query, lang) {
  const typed = plain(query);
  if (typed.length < 3) return null;
  const found = new Map();
  for (const row of rows) {
    for (const [field, order] of [["city", 0], ["area", 1]]) {
      for (const f of [field, `${field}_he`]) {
        const name = plain(row[f] || "");
        const full = field === "area" ? [name, `${name} ${plain(row.city || "")}`, `${name} ${plain(row.city_he || "")}`] : [name];
        if (!name || !full.some((n) => n.startsWith(typed))) continue;
        const rank = (full.includes(typed) ? 0 : 2) + order;
        const one = found.get(`${field} ${name}`) || { field, name, rank, count: 0 };
        found.set(`${field} ${name}`, { ...one, rank: Math.min(one.rank, rank), count: one.count + 1 });
      }
    }
  }
  const [best] = [...found.values()].sort((a, b) => a.rank - b.rank || b.count - a.count);
  if (!best) return null;
  // "Tel Aviv" and "Tel Aviv-Yafo" are one city.
  const same = (value) => { const n = plain(value || ""); return !!n && (n === best.name || n.startsWith(`${best.name} `) || best.name.startsWith(`${n} `)); };
  const all = rows.filter((r) => same(r[best.field]) || same(r[`${best.field}_he`]));
  const center = { lat: middle(all.map((r) => r.lat)), lng: middle(all.map((r) => r.lng)) };
  const near = all.filter((r) => metersBetween(center, r) <= ACROSS);
  return { name: all.map((r) => pick(r, best.field, lang)).find(Boolean), ...center, bounds: boundsOf(near) };
}

// Nearest first once we know where someone is, otherwise by city and then name.
export function sortBookcases(rows, me, lang) {
  if (me) return rows.map((r) => ({ ...r, meters: metersBetween(me, r) })).sort((a, b) => a.meters - b.meters);
  const key = (r) => `${cityName(r, lang) || "\uffff"}\n${bookcaseName(r, lang)}`;
  return [...rows].sort((a, b) => key(a).localeCompare(key(b), lang, { numeric: true }));
}

export const directionsUrl = ({ lat, lng }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
