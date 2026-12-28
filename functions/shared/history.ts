// Past loans, as the borrower and the lender each see them, with the ratings left on them.
// Three ratings hang off a loan: `book_rating` on the LendingHistory row is what the borrower
// thought of the book, and up to two Reviews are what the lender and the borrower thought of
// each other. A Review is about the borrower unless its `about` says "lender".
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

export const reviewAbout = (review) => (review.about === "lender" ? "lender" : "borrower");

const indexBy = (rows, field) => Object.fromEntries(rows.map((r) => [r[field], r]));

// Every loan someone was part of, past and present, each with their `role` in it.
async function loansOf(entities, me) {
  const [borrowed, myLibraries] = await Promise.all([
    byEmail(entities.LendingHistory, "borrower_email", me),
    byEmail(entities.Library, "owner_email", me),
  ]);
  const mine = new Set(myLibraries.map((l) => l.id));
  const lent = (await byIds(entities.LendingHistory, "library_id", [...mine]))
    .filter((h) => normEmail(h.borrower_email) !== me);
  return [
    // Checking out your own book isn't borrowing.
    ...borrowed.filter((h) => !mine.has(h.library_id)).map((h) => ({ ...h, role: "borrower" })),
    ...lent.map((h) => ({ ...h, role: "lender" })),
  ];
}

// The same loans for counting ("how many books did I lend this year?"): what, with whom, since when.
export async function loanHistory(entities, viewerEmail) {
  const me = normEmail(viewerEmail);
  if (!me) return [];
  const loans = await loansOf(entities, me);
  const libraryById = indexBy(await byIds(entities.Library, "id", unique(loans.filter((h) => h.role === "borrower").map((h) => h.library_id))), "id");
  return loans
    .map((h) => ({
      book_id: h.book_id || h.id,
      title: h.book_title || "",
      role: h.role,
      who: h.role === "lender" ? publicName(h.borrower_name, publicEmail(h.borrower_email) || "") : publicName(libraryById[h.library_id]?.owner_name, ""),
      date: String(h.checked_out_date || h.created_date || "").slice(0, 10),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function pastLoans(entities, viewerEmail) {
  const me = normEmail(viewerEmail);
  if (!me) return [];
  const loans = (await loansOf(entities, me)).filter(returned);

  const [books, libraries, reviews] = await Promise.all([
    byIds(entities.Book, "id", unique(loans.map((h) => h.book_id))),
    byIds(entities.Library, "id", unique(loans.map((h) => h.library_id))),
    byIds(entities.Review, "lending_history_id", loans.map((h) => h.id)),
  ]);
  const bookById = indexBy(books, "id");
  const libraryById = indexBy(libraries, "id");
  const reviewsAbout = (role) => indexBy(reviews.filter((r) => reviewAbout(r) === role), "lending_history_id");
  const ofBorrower = reviewsAbout("borrower");
  const ofLender = reviewsAbout("lender");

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
        borrower_rating: ofBorrower[h.id]?.rating || null,
        lender_rating: ofLender[h.id]?.rating || null,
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

// The two people in a returned loan, or null when there aren't two.
export async function sidesOf(entities, loan) {
  const library = loan?.library_id ? await entities.Library.get(loan.library_id).catch(() => null) : null;
  if (!library || !returned(loan)) return null;
  const borrower = { email: loan.borrower_email, name: loan.borrower_name || "" };
  const lender = { email: library.owner_email, name: library.owner_name || "" };
  if (!normEmail(borrower.email) || !normEmail(lender.email) || normEmail(borrower.email) === normEmail(lender.email)) return null;
  return { borrower, lender };
}

// The returned loan a review is about, with both sides' details, or null unless `reviewerEmail`
// was the other side of it. A review always hangs off a real loan, so nobody can rate a
// stranger or count twice. The "book returned" notification knows the book and the borrower
// but not the loan, so without an id it's the latest one that fits.
export async function loanForReview(entities, reviewerEmail, { about, loanId, bookId, borrowerEmail }) {
  const me = normEmail(reviewerEmail);
  let loan = null;
  if (loanId) {
    loan = await entities.LendingHistory.get(loanId).catch(() => null);
  } else if (bookId && borrowerEmail) {
    const day = (h) => h.returned_date || h.checked_out_date || "";
    [loan] = (await byIds(entities.LendingHistory, "book_id", [bookId]))
      .filter((h) => returned(h) && normEmail(h.borrower_email) === normEmail(borrowerEmail))
      .sort((a, b) => day(b).localeCompare(day(a)));
  }
  const sides = await sidesOf(entities, loan);
  if (!sides) return null;
  const { borrower, lender } = sides;
  const [reviewer, reviewee] = about === "lender" ? [borrower, lender] : [lender, borrower];
  return me && normEmail(reviewer.email) === me ? { loan, reviewer, reviewee } : null;
}

// Someone's one score for their profile: the average of every review they got, whether they
// were borrowing or lending. Being on time is about books they borrowed.
export async function ratingsOf(entities, email) {
  const me = normEmail(email);
  const reviews = me ? await byEmail(entities.Review, "reviewee_email", me) : [];
  // Early reviews could be saved without their loan and then again with it. Count those once.
  const key = (r) => `${normEmail(r.reviewer_email)} ${r.book_id}`;
  const withLoan = new Set(reviews.filter((r) => r.lending_history_id).map(key));
  const counted = reviews.filter((r) => r.lending_history_id || !withLoan.has(key(r)));
  const rated = counted.filter((r) => r.rating);
  const borrowing = rated.filter((r) => reviewAbout(r) === "borrower");
  return {
    count: rated.length,
    average: rated.length ? rated.reduce((sum, r) => sum + r.rating, 0) / rated.length : null,
    always_on_time: borrowing.length > 0 && borrowing.every((r) => r.returned_on_time),
  };
}
