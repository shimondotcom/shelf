import { bookcaseList } from "../../lib/bookcaseList.js";
import { bookcaseName, cityName } from "../../src/lib/bookcases.js";
const FIELDS = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he", "lat", "lng", "about", "hours", "website", "photo", "photo_credit", "photo_page"];
const publicBookcase = (row) => Object.fromEntries(FIELDS.filter((f) => row[f] !== null && row[f] !== void 0 && row[f] !== "").map((f) => [f, row[f]]));
async function allBookcases(api) {
  const rows = await api.asServiceRole.entities.Bookcase.filter({ gone: false }, "id", 1e4);
  return [...bookcaseList.filter((b) => !b.gone), ...rows].map(publicBookcase);
}
async function findBookcase(api, id) {
  const row = bookcaseList.find((b) => b.id === id) || (await api.asServiceRole.entities.Bookcase.filter({ id: String(id) }))[0];
  return row ? { ...publicBookcase(row), gone: !!row.gone } : null;
}
export {
  allBookcases,
  bookcaseName,
  cityName,
  findBookcase,
  publicBookcase
};
