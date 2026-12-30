import { normEmail, publicName } from "./groups.js";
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
const publicBook = (book) => ({
  ...Object.fromEntries(BOOK_FIELDS.map((k) => [k, book[k] ?? null])),
  edition_guess: !!book.needs_isbn
  // nobody has seen its ISBN (server/agent/bookDetails.js)
});
const borrowedBook = (book, user) => ({
  ...publicBook(book),
  checked_out_date: book.checked_out_date ?? null,
  owner_name: publicName(book.owner_name, ""),
  mine: normEmail(book.owner_email) === normEmail(user.email)
});
const REQUEST_FIELDS = [
  "id",
  "created_date",
  "updated_date",
  "book_id",
  "book_title",
  "library_id",
  "status",
  "requested_date",
  "due_date",
  "notes",
  "handover",
  "handover_checks"
];
const ownRequest = (request) => ({
  ...Object.fromEntries(REQUEST_FIELDS.map((k) => [k, request[k] ?? null])),
  ...request.nearby && !["approved", "lent"].includes(request.status) && { library_id: null },
  owner_name: publicName(request.owner_name, "")
});
export {
  borrowedBook,
  ownRequest,
  publicBook,
  publicLibrary
};
