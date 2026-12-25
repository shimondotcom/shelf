import { publicName } from "./groups.js";
const publicLibrary = (lib) => ({
  id: lib.id,
  name: lib.name,
  slug: lib.slug,
  description: lib.description,
  category: lib.category,
  cover_image: lib.cover_image,
  owner_name: publicName(lib.owner_name, ""),
  owner_username: lib.owner_username
});
const BOOK_FIELDS = [
  "id",
  "created_date",
  "library_id",
  "isbn",
  "title",
  "author",
  "description",
  "cover_image",
  "published_year",
  "publisher",
  "pages",
  "language",
  "subjects",
  "edition",
  "binding",
  "status",
  "due_date"
];
const publicBook = (book) => Object.fromEntries(BOOK_FIELDS.map((k) => [k, book[k] ?? null]));
export {
  publicBook,
  publicLibrary
};
