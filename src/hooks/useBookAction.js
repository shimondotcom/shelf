import { useMutation } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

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
        const res = await base44.functions.invoke("lendBook", {
          book_id: book.id,
          borrower_name: payload.borrowerName,
          borrower_email: payload.borrowerEmail,
          due_date: payload.dueDate,
        });
        const updated = res?.data?.book;
        if (!updated) throw new Error(res?.data?.error || "Could not lend this book.");
        return updated;
      }
      if (action === "return") {
        const updated = await base44.entities.Book.update(book.id, {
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
        const res = await base44.functions.invoke("borrowBook", {
          book_id: book.id,
          borrower_name: payload.borrowerName,
          borrower_email: payload.borrowerEmail,
          due_date: payload.dueDate,
        });
        const updated = res?.data?.book;
        if (!updated) throw new Error(res?.data?.error || "Could not borrow this book.");
        return updated;
      }
      throw new Error("Unknown book action");
    },
    onMutate: ({ action, book, payload }) => {
      const previous = { ...book };
      let optimistic;
      if (action === "return") {
        optimistic = { ...book, status: "available", borrower_name: null, borrower_email: null, due_date: null, checked_out_date: null };
      } else {
        // borrow + lend both move the book to checked_out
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
      onSettled?.(serverBook);
    },
  });
}