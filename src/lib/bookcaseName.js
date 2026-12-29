import { lang } from "@/i18n";

// A street bookcase in the reader's language. Some have no name, only an address or a city.
const local = (p, field) => (lang === "he" ? p[`${field}_he`] || p[field] : p[field] || p[`${field}_he`]) || "";
export const placeName = (p) => local(p, "name") || p.address || local(p, "city");
export const placeArea = (p) => [...new Set([p.address, local(p, "city")])].filter((x) => x && x !== placeName(p)).join(", ");
