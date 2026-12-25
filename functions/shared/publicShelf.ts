import { publicName } from "./groups.ts";

// What other people may see of a shelf and its books. Shelf pages are open to anyone, so
// this lists what to show rather than what to hide: no emails, borrowers or where it is
// (friends see the area, see area.ts).

export const publicLibrary = (lib) => ({
  id: lib.id,
  name: lib.name,
  slug: lib.slug,
  description: lib.description,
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
