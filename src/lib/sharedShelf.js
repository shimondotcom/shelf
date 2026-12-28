// Two people can share one shelf (functions/shared/household.ts). `user.shelf_partner` is the
// address of the other one, or null. Each book and location keeps its own owner.
const same = (a, b) => (a || "").toLowerCase() === (b || "").toLowerCase();

export const shelfEmails = (user) => [user?.email, user?.shelf_partner].filter(Boolean);
export const isOnMyShelf = (user, ownerEmail) => shelfEmails(user).some((e) => same(e, ownerEmail));
export const isMine = (user, ownerEmail) => same(user?.email, ownerEmail);

// Whether this person is the one reading it, when it's marked as being read.
export const isReadByMe = (user, book) => isMine(user, book.read_by_email || book.owner_email);

// Hidden books are only for whoever hid them. The database leaves them out already, except for admins.
export const mayShow = (user, book) => !book.only_me || isMine(user, book.owner_email);

// The locations to show: [{ lib, books, mine }]. When each of them has just one, it's one shelf,
// and new books go to this person's own.
export function shelfSections(user, libraries, libraryBooks) {
  const sections = libraries.map((lib) => ({ lib, books: libraryBooks[lib.id] || [], mine: isMine(user, lib.owner_email) }));
  const mine = sections.filter((s) => s.mine);
  if (sections.length !== 2 || mine.length !== 1) return [...mine, ...sections.filter((s) => !s.mine)];
  return [{ ...mine[0], books: sections.flatMap((s) => s.books) }];
}
