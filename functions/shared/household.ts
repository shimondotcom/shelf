// Two people who live together can share one shelf (Shimon, December 2026): a row in
// shelf_partners, made when the second one says yes (functions/shelfPartner.ts).
//
//   - Every book keeps its owner, so when they stop sharing each keeps their own.
//   - Both see all the books, except the ones either keeps hidden, and both run them: add, edit,
//     remove, answer requests, lend, mark as returned. Always ask runsShelf, never compare the
//     owner's address with the person's.
//   - A borrow request goes to both. Whoever says yes takes over that loan: the request gets their
//     address, and while the book is out books.lent_by_email says who lent it (lenderOf). The
//     loan is kept with that person's shelf, so past loans, ratings and deposits stay theirs.
//   - Friends and groups of either see the books of both, under both names (jointName).
//   - What someone reads, borrows and tells Dewey stays their own. books.read_by_email says who
//     is reading a book when it isn't its owner (readerOf); the other sees only that it's being read.
//
// `entities` is a service-role entity client.
import { normEmail, publicName } from "./groups.ts";
import { homeShelf } from "./homeShelf.ts";

// If this can't be read, people see and run only their own books, never more.
async function accepted(entities, query, limit) {
  try {
    return await entities.ShelfPartner.filter({ ...query, status: "accepted" }, null, limit);
  } catch (e) {
    console.error("shelf partners", e.message);
    return [];
  }
}

// Everyone who shares a shelf: address -> the other one's.
export async function allPartners(entities) {
  const rows = await accepted(entities, {}, 5000);
  const map = new Map();
  for (const r of rows) {
    const [a, b] = [normEmail(r.inviter_email), normEmail(r.invitee_email)];
    if (!a || !b || a === b) continue;
    map.set(a, b);
    map.set(b, a);
  }
  return map;
}

export async function partnerOf(entities, email) {
  const me = normEmail(email);
  if (!me) return null;
  const rows = await accepted(entities, { $or: [{ inviter_email: me }, { invitee_email: me }] }, 1);
  return rows[0] ? (normEmail(rows[0].inviter_email) === me ? normEmail(rows[0].invitee_email) : normEmail(rows[0].inviter_email)) : null;
}

// The person, and whoever they share a shelf with.
export async function household(entities, email) {
  const partner = await partnerOf(entities, email);
  return [normEmail(email), ...(partner ? [partner] : [])];
}

// These people and whoever they share with, for finding all the books they can lend.
export const withPartners = (partners, emails) => {
  const all = emails.map(normEmail).filter(Boolean);
  return [...new Set([...all, ...all.map((e) => partners.get(e)).filter(Boolean)])];
};

// Can this person act for the owner of a book or a library?
export async function runsShelf(entities, user, ownerEmail) {
  const [me, owner] = [normEmail(user?.email), normEmail(ownerEmail)];
  return !!me && !!owner && (me === owner || (await partnerOf(entities, me)) === owner);
}

// Whether they may see and change this book: a partner never gets a hidden one.
export const runsBook = async (entities, user, book, ownerEmail = book?.owner_email) =>
  !!book && (normEmail(user?.email) === normEmail(ownerEmail) || (!hiddenBook(book) && await runsShelf(entities, user, ownerEmail)));

const hiddenBook = (b) => b.only_me === true || b.only_me === "true";

// Everything on the shelf of someone and whoever they share with, without what the other one hides.
export async function shelfBooks(entities, user, query = {}, limit = 5000) {
  const emails = await household(entities, user.email);
  const books = await entities.Book.filter({ ...query, owner_email: { $in: [...new Set([user.email, ...emails])] } }, "-created_date", limit);
  return books.filter((b) => normEmail(b.owner_email) === emails[0] || !hiddenBook(b));
}

// Who a loan is with: whoever lent the book, else its owner.
export const lenderOf = (book, library = null) =>
  (book.status === "checked_out" && book.lent_by_email) || book.owner_email || library?.owner_email || null;

export const readerOf = (book) => normEmail((book.status === "personal" && book.read_by_email) || book.owner_email);

// "Dana & Adam Cohen", for other people. A name that's missing is left out.
export function jointName(one, other) {
  const [a, b] = [publicName(one, ""), publicName(other, "")];
  if (!a || !b) return a || b;
  const [x, y] = [a.split(/\s+/), b.split(/\s+/)];
  const family = x.length > 1 && y.length > 1 && x.at(-1).toLowerCase() === y.at(-1).toLowerCase();
  return `${family ? x.slice(0, -1).join(" ") : a} & ${b}`;
}

// What to call the owner of a book, for other people. nameOf: address -> their own name.
export const shelfName = (partners, nameOf, email) => {
  const owner = normEmail(email);
  const other = partners.get(owner);
  if (!other) return publicName(nameOf(owner), "");
  // The same order whichever of them owns the book, so it reads as one shelf.
  const [a, b] = [owner, other].sort();
  return jointName(nameOf(a), nameOf(b));
};

// The names of both for one owner, looked up.
export async function shelfNameOf(entities, email) {
  const emails = await household(entities, email);
  const users = await entities.User.filter({ email: { $in: emails } }, null, 2);
  const names = new Map(users.map((u) => [normEmail(u.email), u.full_name]));
  return shelfName(new Map(emails.length > 1 ? [[emails[0], emails[1]]] : []), (e) => names.get(e) || "", emails[0]);
}

// Who lends when this person hands over a book from the shelf they run: they do, also when it
// belongs to the one they share with. Anyone else who can act (an admin) does it for the owner.
// -> { email, name, library_id: where the loan is kept, on_book: what to save on the book }
export async function lendAs(entities, user, book, owner: { email: string, name?: string }) {
  const theirs = normEmail(user.email) !== normEmail(owner.email) && await runsBook(entities, user, book, owner.email);
  return loanFor(entities, book, theirs ? { email: user.email, name: user.full_name } : owner, owner);
}

// The same for a request that somebody already said yes to, so its owner_email is the lender.
export async function loanFor(entities, book, lender, owner: { email: string, name?: string } = { email: book.owner_email }) {
  const borrowed = !!book.owner_email && normEmail(lender.email) !== normEmail(book.owner_email);
  if (!borrowed) return { ...lender, library_id: book.library_id, on_book: { owner_email: owner.email || book.owner_email, owner_name: lender.name || book.owner_name } };
  const [person] = await entities.User.filter({ email: normEmail(lender.email) }, null, 1);
  const shelf = person ? await homeShelf(entities, person) : null;
  return {
    ...lender, library_id: shelf?.id || book.library_id,
    on_book: { owner_email: book.owner_email, owner_name: lender.name || null, lent_by_email: normEmail(lender.email) },
  };
}

// The shelf a lent book's loan is kept with, for jobs that have read all libraries.
export function lenderLibrary(libraries, book) {
  if (book.status === "checked_out" && book.lent_by_email) {
    const theirs = libraries.filter((l) => normEmail(l.owner_email) === normEmail(book.lent_by_email))
      .sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)));
    if (theirs[0]) return theirs[0];
  }
  return libraries.find((l) => l.id === book.library_id);
}

// Borrow requests this person can answer: everything still pending for either of them, and the
// ones they said yes to themselves.
export async function openRequestsFor(entities, user, limit = 50) {
  const emails = await household(entities, user.email);
  const rows = await entities.LendingRequest.filter({ owner_email: { $in: [...new Set([user.email, ...emails])] }, status: { $in: ["pending", "approved"] } }, "-created_date", limit);
  return rows.filter((r) => r.status === "pending" || normEmail(r.owner_email) === emails[0]);
}
