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

const plain = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u0591-\u05c7]/g, "").replace(/[-־–'"׳״’.,]/g, " ").replace(/\s+/g, " ").trim();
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

// Nearest first once we know where someone is, otherwise by city and then name.
export function sortBookcases(rows, me, lang) {
  if (me) return rows.map((r) => ({ ...r, meters: metersBetween(me, r) })).sort((a, b) => a.meters - b.meters);
  const key = (r) => `${cityName(r, lang) || "\uffff"}\n${bookcaseName(r, lang)}`;
  return [...rows].sort((a, b) => key(a).localeCompare(key(b), lang, { numeric: true }));
}

export const directionsUrl = ({ lat, lng }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
