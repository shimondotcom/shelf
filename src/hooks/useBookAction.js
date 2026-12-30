import { useMutation } from "@tanstack/react-query";
import { api } from "@/api/client";
import { t } from "@/i18n";

/**
 * Optimistic book-action mutations (Borrow / Lend / Return).
 *
 * Each action computes the expected next state of the book locally and calls
 * onOptimistic() immediately so the UI updates instantly. The real network call
 * runs in the background; if it fails, onRollback() restores the previous book.
 *
 * The server's authoritative record is passed to onSettled() on success so the
 * caller can reconcile (e.g. exact timestamps written server-side).
 */
export function useBookAction({ onOptimistic, onSettled, onRollback, onError }) {
  return useMutation({
    mutationFn: async ({ action, book, payload }) => {
      if (action === "lend") {
        // Server-side so LendingHistory, notifications and the confirmation
        // email always fire reliably (not best-effort from the client).
        const res = await api.functions.invoke("lendBook", {
          book_id: book.id,
          borrower_name: payload.borrowerName,
          borrower_email: payload.borrowerEmail,
          due_date: payload.dueDate,
        });
        const updated = res?.data?.book;
        if (!updated) throw new Error(res?.data?.error || t("Could not lend this book."));
        return updated;
      }
      if (action === "return") {
        const updated = await api.entities.Book.update(book.id, {
          status: "available",
          borrower_name: null,
          borrower_email: null,
          due_date: null,
          checked_out_date: null,
          status_updated_at: new Date().toISOString(),
        });
        return updated;
      }
      if (action === "borrow") {
        // Borrowing now creates a PENDING request for the owner to approve —
        // the book is NOT checked out here.
        const res = await api.functions.invoke("requestBook", {
          book_id: book.id,
          borrower_name: payload.borrowerName,
          borrower_email: payload.borrowerEmail,
          due_date: payload.dueDate,
          group_id: payload.groupId || undefined,
          no_books: payload.noBooks || undefined,
        });
        const request = res?.data?.request;
        if (!request) throw new Error(res?.data?.error || t("Could not send borrow request."));
        // Book stays available (unchanged) until the owner approves.
        return null;
      }
      throw new Error(t("Unknown book action"));
    },
    onMutate: ({ action, book, payload }) => {
      // Borrowing only sends a request: the book stays as it is, and the window stays open to
      // say that it was sent, or why not.
      if (action === "borrow") return {};
      const previous = { ...book };
      let optimistic;
      if (action === "return") {
        optimistic = { ...book, status: "available", borrower_name: null, borrower_email: null, due_date: null, checked_out_date: null };
      } else {
        // lend moves the book to checked_out
        optimistic = {
          ...book,
          status: "checked_out",
          borrower_name: payload?.borrowerName,
          borrower_email: payload?.borrowerEmail,
          due_date: payload?.dueDate,
        };
      }
      onOptimistic?.(optimistic);
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) onRollback?.(context.previous);
      onError?.(err);
    },
    onSuccess: (serverBook) => {
      if (serverBook) onSettled?.(serverBook);
    },
  });
}