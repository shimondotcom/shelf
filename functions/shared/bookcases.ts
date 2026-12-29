// Public street bookcases: those from OpenStreetMap ship with the code (lib/bookcaseList.js, made by
// scripts/bookcases.mjs), any others are in the bookcases table (0026_bookcases.sql).
import { bookcaseList } from "../../lib/bookcaseList.js";
// What to call one is shared with the browser.
export { bookcaseName, cityName, metersBetween } from "../../src/lib/bookcases.js";

const FIELDS = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he", "lat", "lng", "about", "hours", "website", "photo", "photo_credit", "photo_page"];

// Only what there is, because most bookcases have few details and the list has many of them.
export const publicBookcase = (row) =>
  Object.fromEntries(FIELDS.filter((f) => row[f] !== null && row[f] !== undefined && row[f] !== "").map((f) => [f, row[f]]));

// A row with the id of one from OpenStreetMap only says what people told us about that one: that
// it's gone, and a newer photo.
const both = (listed, row) => !listed ? row : !row ? listed : {
  ...listed, gone: !!(listed.gone || row.gone), ...(row.photo && { photo: row.photo, photo_credit: null, photo_page: null }),
};

export async function allBookcases(api) {
  const rows = new Map((await api.asServiceRole.entities.Bookcase.list("id", 10000)).map((r) => [r.id, r]));
  const listed = bookcaseList.map((b) => {
    const row = rows.get(b.id);
    rows.delete(b.id);
    return both(b, row);
  });
  return [...listed, ...rows.values()].filter((b) => !b.gone).map(publicBookcase);
}

export const listedBookcase = (id) => bookcaseList.find((b) => b.id === id) || null;

// One bookcase by its id, also when it's gone since: a sticker can still name it. null when unknown.
export async function findBookcase(api, id) {
  const found = both(listedBookcase(id), (await api.asServiceRole.entities.Bookcase.filter({ id: String(id) }))[0]);
  return found ? { ...publicBookcase(found), gone: !!found.gone } : null;
}
