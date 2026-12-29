import { bookcaseList } from "../../lib/bookcaseList.js";
import { bookcaseName, cityName, metersBetween } from "../../src/lib/bookcases.js";
const FIELDS = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he", "lat", "lng", "about", "hours", "website", "photo", "photo_credit", "photo_page"];
const publicBookcase = (row) => Object.fromEntries(FIELDS.filter((f) => row[f] !== null && row[f] !== void 0 && row[f] !== "").map((f) => [f, row[f]]));
const both = (listed, row) => !listed ? row : !row ? listed : {
  ...listed,
  gone: !!(listed.gone || row.gone),
  ...row.photo && { photo: row.photo, photo_credit: null, photo_page: null }
};
async function allBookcases(api) {
  const rows = new Map((await api.asServiceRole.entities.Bookcase.list("id", 1e4)).map((r) => [r.id, r]));
  const listed = bookcaseList.map((b) => {
    const row = rows.get(b.id);
    rows.delete(b.id);
    return both(b, row);
  });
  return [...listed, ...rows.values()].filter((b) => !b.gone).map(publicBookcase);
}
const listedBookcase = (id) => bookcaseList.find((b) => b.id === id) || null;
async function findBookcase(api, id) {
  const found = both(listedBookcase(id), (await api.asServiceRole.entities.Bookcase.filter({ id: String(id) }))[0]);
  return found ? { ...publicBookcase(found), gone: !!found.gone } : null;
}
export {
  allBookcases,
  bookcaseName,
  cityName,
  findBookcase,
  listedBookcase,
  metersBetween,
  publicBookcase
};
