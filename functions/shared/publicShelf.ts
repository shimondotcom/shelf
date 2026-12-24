import { publicName } from "./groups.ts";

// What other people may see of a shelf and its books. Shelf pages are open to anyone, so
// this lists what to show rather than what to hide: no emails, borrowers or coordinates.

// "12 Main St, Brooklyn, NY, USA" -> "NY, USA". The first part is usually the street, so it's
// never shown, even when there is little else.
export const area = (address) => String(address || "").split(",").map((s) => s.trim()).filter(Boolean).slice(1).slice(-2).join(", ");

export const publicLibrary = (lib) => ({
  id: lib.id,
  name: lib.name,
  slug: lib.slug,
  description: lib.description,
  address: area(lib.address),
  category: lib.category,
  cover_image: lib.cover_image,
  owner_name: publicName(lib.owner_name, ""),
  owner_username: lib.owner_username,
});

const BOOK_FIELDS = [
  "id", "created_date", "library_id", "isbn", "title", "author", "description", "cover_image", "published_year",
  "publisher", "pages", "language", "subjects", "edition", "binding", "status", "due_date",
];
export const publicBook = (book) => Object.fromEntries(BOOK_FIELDS.map((k) => [k, book[k] ?? null]));
