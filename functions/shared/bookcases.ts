// Public street bookcases (0026_bookcases.sql). What to call one is shared with the browser.
export { bookcaseName, cityName } from "../../src/lib/bookcases.js";

const FIELDS = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he", "lat", "lng", "about", "hours", "website", "photo", "photo_credit", "photo_page"];

// Only what there is, because most bookcases have few details and the list has hundreds of them.
export const publicBookcase = (row) =>
  Object.fromEntries(FIELDS.filter((f) => row[f] !== null && row[f] !== undefined && row[f] !== "").map((f) => [f, row[f]]));
