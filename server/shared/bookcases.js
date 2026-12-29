import { bookcaseName, cityName } from "../../src/lib/bookcases.js";
const FIELDS = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he", "lat", "lng", "about", "hours", "website", "photo", "photo_credit", "photo_page"];
const publicBookcase = (row) => Object.fromEntries(FIELDS.filter((f) => row[f] !== null && row[f] !== void 0 && row[f] !== "").map((f) => [f, row[f]]));
export {
  bookcaseName,
  cityName,
  publicBookcase
};
