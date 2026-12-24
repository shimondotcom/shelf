// Past loans, as the borrower and the lender each see them, with the ratings left on them.
// Two ratings hang off a loan: `book_rating` on the LendingHistory row is what the borrower
// thought of the book, and a Review is what the lender thought of the borrower.
import { normEmail, publicEmail, publicName } from "./groups.ts";

const returned = (loan) => (loan.status || "").startsWith("returned");
const unique = (values) => [...new Set(values.filter(Boolean))];

// Stored emails keep the capitals they were typed with, so match loosely, then exactly.
async function byEmail(entity, field, email) {
  const rows = await entity.filter({ [field]: { $regex: email } });
  return rows.filter((r) => normEmail(r[field]) === email);
}

// In batches, because the ids travel in the request's URL.
async function byIds(entity, field, ids) {
  const batches = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  return (await Promise.all(batches.map((batch) => entity.filter({ [field]: { $in: batch } })))).flat();
}

const indexBy = (rows, field) => Object.fromEntries(rows.map((r) => [r[field], r]));

export async function pastLoans(entities, viewerEmail) {
  const me = normEmail(viewerEmail);
  if (!me) return [];
  const [borrowed, myLibraries] = await Promise.all([
    byEmail(entities.LendingHistory, "borrower_email", me),
    byEmail(entities.Library, "owner_email", me),
  ]);
  const mine = new Set(myLibraries.map((l) => l.id));
  const lent = (await byIds(entities.LendingHistory, "library_id", [...mine]))
    .filter((h) => normEmail(h.borrower_email) !== me);
  const loans = [
    // Checking out your own book isn't borrowing.
    ...borrowed.filter((h) => !mine.has(h.library_id)).map((h) => ({ ...h, role: "borrower" })),
    ...lent.map((h) => ({ ...h, role: "lender" })),
  ].filter(returned);

  const [books, libraries, reviews] = await Promise.all([
    byIds(entities.Book, "id", unique(loans.map((h) => h.book_id))),
    byIds(entities.Library, "id", unique(loans.map((h) => h.library_id))),
    byIds(entities.Review, "lending_history_id", loans.map((h) => h.id)),
  ]);
  const bookById = indexBy(books, "id");
  const libraryById = indexBy(libraries, "id");
  const reviewByLoan = indexBy(reviews, "lending_history_id");

  return loans
    .map((h) => {
      const book = bookById[h.book_id];
      const lending = h.role === "lender";
      const name = lending ? h.borrower_name : libraryById[h.library_id]?.owner_name || book?.owner_name;
      return {
        id: h.id,
        role: h.role,
        // The book may since have been deleted.
        book_id: book ? h.book_id : null,
        book_title: h.book_title || book?.title || "",
        author: book?.author || "",
        cover_image: book?.cover_image || null,
        person_name: publicName(name, lending ? publicEmail(h.borrower_email) || "" : ""),
        returned_date: h.returned_date || null,
        days_late: h.status === "returned_late" ? h.days_overdue || 1 : 0,
        book_rating: h.book_rating || null,
        borrower_rating: reviewByLoan[h.id]?.rating || null,
      };
    })
    .sort((a, b) => (b.returned_date || "").localeCompare(a.returned_date || ""));
}

// The borrower rates the book they gave back. Rating again replaces the earlier one.
export async function rateBook(entities, viewerEmail, loanId, rating) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Rating must be 1-5", status: 400 };
  const loan = loanId ? await entities.LendingHistory.get(loanId).catch(() => null) : null;
  // Same answer for a loan that isn't yours, so ids can't be probed.
  if (!loan || normEmail(loan.borrower_email) !== normEmail(viewerEmail)) return { error: "Loan not found", status: 404 };
  if (!returned(loan)) return { error: "You can rate a book after returning it.", status: 409 };
  await entities.LendingHistory.update(loan.id, { book_rating: rating });
  return { book_rating: rating };
}

// Who a lender is rating, looked up from one of their own past loans. The website doesn't
// get the address of a WhatsApp-only borrower, so it can only name the loan.
export async function borrowerOfLoan(entities, lenderEmail, loanId) {
  const loan = await entities.LendingHistory.get(loanId).catch(() => null);
  const library = loan?.library_id ? await entities.Library.get(loan.library_id).catch(() => null) : null;
  if (!library || normEmail(library.owner_email) !== normEmail(lenderEmail) || !returned(loan)) return null;
  return loan;
}
