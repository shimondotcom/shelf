import { normEmail, publicName } from "./groups.js";
import { homeShelf } from "./homeShelf.js";
async function accepted(entities, query, limit) {
  try {
    return await entities.ShelfPartner.filter({ ...query, status: "accepted" }, null, limit);
  } catch (e) {
    console.error("shelf partners", e.message);
    return [];
  }
}
async function allPartners(entities) {
  const rows = await accepted(entities, {}, 5e3);
  const map = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const [a, b] = [normEmail(r.inviter_email), normEmail(r.invitee_email)];
    if (!a || !b || a === b) continue;
    map.set(a, b);
    map.set(b, a);
  }
  return map;
}
async function partnerOf(entities, email) {
  const me = normEmail(email);
  if (!me) return null;
  const rows = await accepted(entities, { $or: [{ inviter_email: me }, { invitee_email: me }] }, 1);
  return rows[0] ? normEmail(rows[0].inviter_email) === me ? normEmail(rows[0].invitee_email) : normEmail(rows[0].inviter_email) : null;
}
async function household(entities, email) {
  const partner = await partnerOf(entities, email);
  return [normEmail(email), ...partner ? [partner] : []];
}
const withPartners = (partners, emails) => {
  const all = emails.map(normEmail).filter(Boolean);
  return [.../* @__PURE__ */ new Set([...all, ...all.map((e) => partners.get(e)).filter(Boolean)])];
};
async function runsShelf(entities, user, ownerEmail) {
  const [me, owner] = [normEmail(user?.email), normEmail(ownerEmail)];
  return !!me && !!owner && (me === owner || await partnerOf(entities, me) === owner);
}
const runsBook = async (entities, user, book, ownerEmail = book?.owner_email) => !!book && (normEmail(user?.email) === normEmail(ownerEmail) || !hiddenBook(book) && await runsShelf(entities, user, ownerEmail));
const hiddenBook = (b) => b.only_me === true || b.only_me === "true";
async function shelfBooks(entities, user, query = {}, limit = 5e3) {
  const emails = await household(entities, user.email);
  const books = await entities.Book.filter({ ...query, owner_email: { $in: [.../* @__PURE__ */ new Set([user.email, ...emails])] } }, "-created_date", limit);
  return books.filter((b) => normEmail(b.owner_email) === emails[0] || !hiddenBook(b));
}
const lenderOf = (book, library = null) => book.status === "checked_out" && book.lent_by_email || book.owner_email || library?.owner_email || null;
const readerOf = (book) => normEmail(book.status === "personal" && book.read_by_email || book.owner_email);
function jointName(one, other) {
  const [a, b] = [publicName(one, ""), publicName(other, "")];
  if (!a || !b) return a || b;
  const [x, y] = [a.split(/\s+/), b.split(/\s+/)];
  const family = x.length > 1 && y.length > 1 && x.at(-1).toLowerCase() === y.at(-1).toLowerCase();
  return `${family ? x.slice(0, -1).join(" ") : a} & ${b}`;
}
const shelfName = (partners, nameOf, email) => {
  const owner = normEmail(email);
  const other = partners.get(owner);
  if (!other) return publicName(nameOf(owner), "");
  const [a, b] = [owner, other].sort();
  return jointName(nameOf(a), nameOf(b));
};
async function shelfNameOf(entities, email) {
  const emails = await household(entities, email);
  const users = await entities.User.filter({ email: { $in: emails } }, null, 2);
  const names = new Map(users.map((u) => [normEmail(u.email), u.full_name]));
  return shelfName(new Map(emails.length > 1 ? [[emails[0], emails[1]]] : []), (e) => names.get(e) || "", emails[0]);
}
async function lendAs(entities, user, book, owner) {
  const theirs = normEmail(user.email) !== normEmail(owner.email) && await runsBook(entities, user, book, owner.email);
  return loanFor(entities, book, theirs ? { email: user.email, name: user.full_name } : owner, owner);
}
async function loanFor(entities, book, lender, owner = { email: book.owner_email }) {
  const borrowed = !!book.owner_email && normEmail(lender.email) !== normEmail(book.owner_email);
  if (!borrowed) return { ...lender, library_id: book.library_id, on_book: { owner_email: owner.email || book.owner_email, owner_name: lender.name || book.owner_name } };
  const [person] = await entities.User.filter({ email: normEmail(lender.email) }, null, 1);
  const shelf = person ? await homeShelf(entities, person) : null;
  return {
    ...lender,
    library_id: shelf?.id || book.library_id,
    on_book: { owner_email: book.owner_email, owner_name: lender.name || null, lent_by_email: normEmail(lender.email) }
  };
}
function lenderLibrary(libraries, book) {
  if (book.status === "checked_out" && book.lent_by_email) {
    const theirs = libraries.filter((l) => normEmail(l.owner_email) === normEmail(book.lent_by_email)).sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)));
    if (theirs[0]) return theirs[0];
  }
  return libraries.find((l) => l.id === book.library_id);
}
async function openRequestsFor(entities, user, limit = 50) {
  const emails = await household(entities, user.email);
  const rows = await entities.LendingRequest.filter({ owner_email: { $in: [.../* @__PURE__ */ new Set([user.email, ...emails])] }, status: { $in: ["pending", "approved"] } }, "-created_date", limit);
  return rows.filter((r) => r.status === "pending" || normEmail(r.owner_email) === emails[0]);
}
export {
  allPartners,
  household,
  jointName,
  lendAs,
  lenderLibrary,
  lenderOf,
  loanFor,
  openRequestsFor,
  partnerOf,
  readerOf,
  runsBook,
  runsShelf,
  shelfBooks,
  shelfName,
  shelfNameOf,
  withPartners
};
