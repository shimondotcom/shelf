// Public street bookcases: those from OpenStreetMap ship with the code (lib/bookcaseList.js, made by
// scripts/bookcases.mjs), any others are in the bookcases table (0026_bookcases.sql).
import { bookcaseList } from "../../lib/bookcaseList.js";
// What to call one is shared with the browser.
export { bookcaseName, cityName } from "../../src/lib/bookcases.js";

const FIELDS = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he", "lat", "lng", "about", "hours", "website", "photo", "photo_credit", "photo_page"];

// Only what there is, because most bookcases have few details and the list has many of them.
export const publicBookcase = (row) =>
  Object.fromEntries(FIELDS.filter((f) => row[f] !== null && row[f] !== undefined && row[f] !== "").map((f) => [f, row[f]]));

export async function allBookcases(api) {
  const rows = await api.asServiceRole.entities.Bookcase.filter({ gone: false }, "id", 10000);
  return [...bookcaseList.filter((b) => !b.gone), ...rows].map(publicBookcase);
}

// One bookcase by its id, also when it's gone since: a sticker can still name it. null when unknown.
export async function findBookcase(api, id) {
  const row = bookcaseList.find((b) => b.id === id) || (await api.asServiceRole.entities.Bookcase.filter({ id: String(id) }))[0];
  return row ? { ...publicBookcase(row), gone: !!row.gone } : null;
}
