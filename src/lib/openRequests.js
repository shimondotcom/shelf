// What still needs the owner of a book: a borrow request without an answer, or a yes whose book
// hasn't changed hands. The number on Lending, the list on its page and the open items under the
// bell all use this, so they always agree.
const same = (a, b) => (a || "").toLowerCase() === (b || "").toLowerCase();

// Lending the book another way can leave its request approved, so the loans decide
// (stillWaiting in functions/shared/handover.ts is the server's version). On a shared shelf
// either of the two can answer, and whoever said yes hands the book over.
export const openRequests = (requests, loans, email) => requests.filter((r) => r.status === "pending"
  || (r.status === "approved" && same(r.owner_email, email)
    && !loans.some((l) => l.book_id === r.book_id && same(l.borrower_email, r.requester_email) && new Date(l.created_date) >= new Date(r.created_date))));

// The open item stands for the "New borrow request" notification: that one is never counted, and
// only shows, as history, once the request is dealt with.
export const isUnread = (n) => !n.read && n.type !== "borrow_requested";
export const besidesOpen = (notifications, open) => {
  const books = new Set(open.map((r) => r.book_id));
  return notifications.filter((n) => n.type !== "borrow_requested" || !books.has(n.book_id));
};
